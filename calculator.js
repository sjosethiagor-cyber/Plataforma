import {
  PRINTER_PROFILES,
  FILAMENT_PROFILES,
  MARKETPLACE_CONFIG,
  ML_WEIGHT_TIERS_GRAMS,
  ML_SHIPPING_MATRIX_2026,
  ML_STEP_CEILINGS,
} from './presets.js';

export class PricingEngine {
  constructor() {
    this.preferences = this.loadPreferences();
  }

  loadPreferences() {
    try {
      const saved = localStorage.getItem('precificadora3d_preferences');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          defaultPrinterId: 'bambu-p1s',
          defaultFilamentId: 'pla',
          defaultFilamentPrice: 80.0,
          defaultKwhCost: 0.85,
          defaultTaxPercent: 6.0,
          defaultPackagingCost: 2.38,
          defaultMachineHourCost: 0.5,
          defaultLossPercent: 5.0,
          defaultDailyHours: 20,
          ...parsed,
          defaultLossPercent:
            parsed.defaultLossPercent !== undefined && parsed.defaultLossPercent !== null && parsed.defaultLossPercent !== ''
              ? Number(parsed.defaultLossPercent)
              : 5.0,
        };
      }
    } catch (e) {
      console.warn('Erro ao carregar preferências:', e);
    }
    return {
      defaultPrinterId: 'bambu-p1s',
      defaultFilamentId: 'pla',
      defaultFilamentPrice: 80.0,
      defaultKwhCost: 0.85,
      defaultTaxPercent: 6.0,
      defaultPackagingCost: 2.38,
      defaultMachineHourCost: 0.5,
      defaultLossPercent: 5.0,
      defaultDailyHours: 20
    };
  }

  savePreferences(prefs) {
    this.preferences = { ...this.preferences, ...prefs };
    try {
      localStorage.setItem('precificadora3d_preferences', JSON.stringify(this.preferences));
    } catch (e) {
      console.warn('Erro ao salvar preferências:', e);
    }
  }

  formatCurrency(value) {
    return Number(value || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  formatPercent(value) {
    return (Number(value || 0)).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + '%';
  }

  /**
   * Calcula o peso cobrado pelo Mercado Livre: maior entre peso físico (peça + embalagem)
   * e peso cubado (Comprimento × Largura × Altura em cm ÷ 6.000).
   */
  getBillableWeightDetails(inputs = {}) {
    const pieceGrams = Math.max(0, Number(inputs.weightGrams) || 0);
    const extraGrams = Math.max(0, Number(inputs.packageExtraGrams) || 0);
    const physicalGrams = pieceGrams + extraGrams;

    const length = Math.max(0, Number(inputs.packageLengthCm) || 0);
    const width = Math.max(0, Number(inputs.packageWidthCm) || 0);
    const height = Math.max(0, Number(inputs.packageHeightCm) || 0);
    const volumetricGrams =
      length > 0 && width > 0 && height > 0
        ? Math.round(((length * width * height) / 6000) * 1000)
        : 0;

    const billableGrams = Math.max(physicalGrams, volumetricGrams);
    return {
      physicalGrams,
      volumetricGrams,
      billableGrams,
      isCubedHigher: volumetricGrams > physicalGrams,
    };
  }

  /**
   * Retorna o custo exato de envio do Mercado Livre (Tabela Oficial 2026 — ajuda/40538)
   * cruzando faixa de preço × peso cobrado.
   */
  getMercadoLivreShippingInfo(price, inputs = {}) {
    const weightInfo = this.getBillableWeightDetails(inputs);
    const w = weightInfo.billableGrams;
    let weightIdx = ML_WEIGHT_TIERS_GRAMS.findIndex((maxG) => w <= maxG);
    if (weightIdx === -1) weightIdx = ML_WEIGHT_TIERS_GRAMS.length - 1;

    const tierMaxGrams = ML_WEIGHT_TIERS_GRAMS[weightIdx];
    const prevMaxGrams = weightIdx === 0 ? 0 : ML_WEIGHT_TIERS_GRAMS[weightIdx - 1];
    const weightBandLabel =
      weightIdx === 0
        ? `Até ${tierMaxGrams}g`
        : `${prevMaxGrams >= 1000 ? `${prevMaxGrams / 1000}kg` : `${prevMaxGrams}g`} a ${tierMaxGrams >= 1000 ? `${tierMaxGrams / 1000}kg` : `${tierMaxGrams}g`}`;

    const safePrice = Math.max(0, Number(price) || 0);
    const priceRow =
      ML_SHIPPING_MATRIX_2026.find((row) => safePrice < row.maxPrice) ||
      ML_SHIPPING_MATRIX_2026[ML_SHIPPING_MATRIX_2026.length - 1];

    return {
      cost: priceRow.rates[weightIdx],
      priceBandLabel: priceRow.label,
      weightBandLabel,
      ...weightInfo,
    };
  }

  /**
   * Calcula todos os custos associados a um determinado preço de venda
   */
  computeCostsForPrice(price, inputs) {
    const {
      marketplaceKey,
      weightGrams = 85,
      filamentPriceKg = 80,
      printHours = 2,
      printMinutes = 30,
      printerWatts = 120,
      costPerKwh = 0.85,
      packagingCost = 2.38,
      machineHourCost = 0.0,
      extraInsumosCost = 0.0,
      taxPercent = 6.0,
      isCpfShopee = false,
      lossMarginPercent = 5.0,
      customShipping = null,
      paymentMethodDirect = 'pix',
      cardFeePercentDirect = 3.5
    } = inputs;

    const totalHours = Math.max(0.01, Number(printHours) + Number(printMinutes) / 60);

    // 1. Custo do filamento (incluindo margem de perda se houver)
    const effectiveLossPercent = Math.max(0, Number(lossMarginPercent) || 0);
    const rawFilamentCost = (Number(weightGrams) / 1000) * Number(filamentPriceKg);
    const lossMultiplier = 1 + (effectiveLossPercent / 100);
    const filamentCost = rawFilamentCost * lossMultiplier;
    const lossCost = filamentCost - rawFilamentCost;

    // 2. Custo de energia elétrica
    // Consumo kWh = (Watts * horas) / 1000
    // Em certas impressoras, o aquecimento inicial consome mais, ajustado linearmente pelo perfil
    const kwhConsumed = (Number(printerWatts) / 1000) * totalHours;
    let electricityCost = kwhConsumed * Number(costPerKwh);
    // Garantir valor mínimo razoável para exibições realistas
    if (electricityCost < 0.05 && totalHours >= 1) electricityCost = 0.05;

    // 3. Custo de embalagem e insumos extras
    const packCost = Number(packagingCost) || 0;
    const insumosCost = Number(extraInsumosCost) || 0;

    // 4. Depreciação / Manutenção de máquina por hora
    const depreciationCost = totalHours * (Number(machineHourCost) || 0);

    // 5. Custo direto de fabricação (independe do preço de venda)
    const directProductionCost = filamentCost + electricityCost + packCost + insumosCost + depreciationCost;

    // 6. Impostos sobre faturamento
    const taxesCost = price * (Number(taxPercent) / 100);

    // 7. Marketplace Fee & Frete
    let marketplaceFee = 0;
    let shippingCost = 0;
    let marketplaceDetailName = '';
    let shippingMeta = null;

    const mp = MARKETPLACE_CONFIG[marketplaceKey] || MARKETPLACE_CONFIG.ml_premium;

    if (marketplaceKey === 'ml_premium' || marketplaceKey === 'ml_classico') {
      const commRate = mp.commissionPercent / 100;
      marketplaceFee = price * commRate;
      marketplaceDetailName = `Taxa ${mp.subTag} (${mp.commissionPercent}%)`;

      if (customShipping !== null && customShipping !== undefined && customShipping !== '') {
        shippingCost = Number(customShipping);
      } else {
        shippingMeta = this.getMercadoLivreShippingInfo(price, inputs);
        shippingCost = shippingMeta.cost;
      }
    } else if (marketplaceKey === 'shopee_fge' || marketplaceKey === 'shopee_padrao') {
      const commRate = mp.commissionPercent / 100;
      const rawComm = price * commRate;
      const commission = Math.min(rawComm, mp.commissionCap);
      const fixed = mp.fixedFee + (isCpfShopee ? mp.cpfExtraFee : 0);
      marketplaceFee = commission + fixed;
      marketplaceDetailName = `Taxa Shopee (${mp.commissionPercent}% + R$ ${fixed.toFixed(2)})`;

      if (customShipping !== null && customShipping !== undefined && customShipping !== '') {
        shippingCost = Number(customShipping);
      } else {
        shippingCost = mp.estimatedShipping || 0;
      }
    } else if (marketplaceKey === 'tiktok_shop') {
      const commRate = mp.commissionPercent / 100;
      marketplaceFee = price * commRate + (mp.fixedFee || 4.00);
      marketplaceDetailName = `Taxa TikTok Shop (${mp.commissionPercent}% + R$ ${(mp.fixedFee || 4).toFixed(2)})`;
      shippingCost = customShipping ? Number(customShipping) : 0;
    } else if (marketplaceKey === 'venda_direta') {
      if (paymentMethodDirect === 'card') {
        marketplaceFee = price * (Number(cardFeePercentDirect) / 100);
        marketplaceDetailName = `Taxa Cartão (${cardFeePercentDirect}%)`;
      } else {
        marketplaceFee = 0;
        marketplaceDetailName = 'Taxa Pix (0%)';
      }
      shippingCost = customShipping ? Number(customShipping) : 0;
    }

    const totalDeductions = marketplaceFee + shippingCost + taxesCost + directProductionCost;
    const netProfit = price - totalDeductions;
    const netMarginPercent = price > 0 ? (netProfit / price) * 100 : 0;

    return {
      price,
      totalHours,
      rawFilamentCost,
      lossMarginPercent: effectiveLossPercent,
      lossCost,
      filamentCost,
      electricityCost,
      packagingCost: packCost,
      insumosCost,
      depreciationCost,
      directProductionCost,
      taxesCost,
      marketplaceFee,
      marketplaceDetailName,
      shippingCost,
      shippingMeta,
      totalDeductions,
      netProfit,
      netMarginPercent
    };
  }

  /**
   * Encontra o Preço de Venda ideal para atingir a Margem Desejada.
   * No Mercado Livre, resolve por faixas contínuas para evitar distorções nos degraus (R$ 49, R$ 79, R$ 100...).
   */
  findPriceForTargetMargin(targetMargin, inputs) {
    const targetM = Number(targetMargin);
    if (targetM >= 95) return 999.0;

    const isMlAuto =
      (inputs.marketplaceKey === 'ml_premium' || inputs.marketplaceKey === 'ml_classico') &&
      (inputs.customShipping === null || inputs.customShipping === undefined || inputs.customShipping === '');

    if (isMlAuto) {
      for (const row of ML_SHIPPING_MATRIX_2026) {
        const minP = Math.max(1.0, row.minPrice);
        const maxP = Number.isFinite(row.maxPrice) ? Math.round((row.maxPrice - 0.01) * 100) / 100 : 5000.0;
        const maxRes = this.computeCostsForPrice(maxP, inputs);
        if (maxRes.netMarginPercent < targetM) {
          continue;
        }

        let low = minP;
        let high = maxP;
        let best = maxP;
        for (let iter = 0; iter < 36; iter++) {
          const mid = (low + high) / 2;
          const res = this.computeCostsForPrice(mid, inputs);
          if (res.netMarginPercent < targetM) {
            low = mid;
          } else {
            best = mid;
            high = mid;
          }
        }
        const rounded = Math.min(maxP, Math.ceil(best * 100) / 100);
        if (this.computeCostsForPrice(rounded, inputs).netMarginPercent >= targetM) {
          return rounded;
        }
        return maxP;
      }
      return 5000.0;
    }

    let low = 1.0;
    let high = 5000.0;
    let bestPrice = low;

    for (let iter = 0; iter < 40; iter++) {
      const mid = (low + high) / 2;
      const result = this.computeCostsForPrice(mid, inputs);

      if (result.netMarginPercent < targetM) {
        low = mid;
      } else {
        bestPrice = mid;
        high = mid;
      }
    }

    return Math.round(bestPrice * 100) / 100;
  }

  /**
   * Arredonda para preço comercial atraente (.90) garantindo a margem
   * sem cruzar acidentalmente um degrau de frete do Mercado Livre.
   */
  roundCommercialPrice(val, inputs = null) {
    if (!val || val <= 0) return 0;
    const floorVal = Math.floor(val);
    const cand = floorVal + 0.90;
    let rounded = cand >= val ? cand : floorVal + 1.90;

    if (
      inputs &&
      (inputs.marketplaceKey === 'ml_premium' || inputs.marketplaceKey === 'ml_classico') &&
      (inputs.customShipping === null || inputs.customShipping === undefined || inputs.customShipping === '')
    ) {
      const crossedRow = ML_SHIPPING_MATRIX_2026.find(
        (r) => Number.isFinite(r.maxPrice) && val < r.maxPrice && rounded >= r.maxPrice
      );
      if (crossedRow) {
        rounded = Math.round((crossedRow.maxPrice - 0.10) * 100) / 100;
      }
    }

    return rounded;
  }

  /**
   * Detecta "armadilhas de degrau" no Mercado Livre (ex.: vender a R$ 82 dá menos lucro que a R$ 78,90).
   */
  analyzeMercadoLivreStep(price, inputs) {
    if (
      !price ||
      price <= 0 ||
      (inputs.marketplaceKey !== 'ml_premium' && inputs.marketplaceKey !== 'ml_classico') ||
      (inputs.customShipping !== null && inputs.customShipping !== undefined && inputs.customShipping !== '')
    ) {
      return null;
    }

    const currentResult = this.computeCostsForPrice(price, inputs);
    let bestOption = null;

    for (const ceiling of ML_STEP_CEILINGS) {
      if (price > ceiling && price <= ceiling + 18) {
        const altResult = this.computeCostsForPrice(ceiling, inputs);
        const profitGain = altResult.netProfit - currentResult.netProfit;
        if (profitGain > 0.05 && (!bestOption || altResult.netProfit > bestOption.betterProfit)) {
          bestOption = {
            betterPrice: ceiling,
            currentPrice: price,
            currentProfit: currentResult.netProfit,
            betterProfit: altResult.netProfit,
            profitGain,
            currentShipping: currentResult.shippingCost,
            betterShipping: altResult.shippingCost,
            currentBandLabel: currentResult.shippingMeta?.priceBandLabel || '',
            betterBandLabel: altResult.shippingMeta?.priceBandLabel || '',
          };
        }
      }
    }

    return bestOption;
  }

  /**
   * Calcula o detalhamento da Equação de Custo de Produção (Unitário e Multiplicado por Kit)
   */
  computeProductionEquation(inputs, quantity = 1, batchPackaging = 'single') {
    const q = Math.max(1, parseInt(quantity, 10) || 1);
    const weight = Number(inputs.weightGrams) || 0;
    const filamentPriceKg = Number(inputs.filamentPriceKg) || 80;
    const lossPercent =
      inputs.lossMarginPercent !== undefined && inputs.lossMarginPercent !== null && inputs.lossMarginPercent !== ''
        ? Math.max(0, Number(inputs.lossMarginPercent))
        : 5.0;
    const lossMultiplier = 1 + (lossPercent / 100);

    const unitHours = Math.max(0, (Number(inputs.printHours) || 0) + (Number(inputs.printMinutes) || 0) / 60);
    const printerWatts = Number(inputs.printerWatts) || 120;
    const costPerKwh = Number(inputs.costPerKwh) || 0.85;

    // Custos Unitários
    const unitFilamentCost = (weight / 1000) * filamentPriceKg * lossMultiplier;
    const unitElectricityCost = (printerWatts / 1000) * unitHours * costPerKwh;
    const unitPackagingCost = Number(inputs.packagingCost) || 0;
    const unitInsumosCost = Number(inputs.extraInsumosCost) || 0;
    const unitDepreciationCost = unitHours * (Number(inputs.machineHourCost) || 0);
    const unitProductionCost = unitFilamentCost + unitElectricityCost + unitPackagingCost + unitInsumosCost + unitDepreciationCost;

    // Multiplicação da Equação para o Kit
    const totalWeightGrams = weight * q;
    const totalPrintHours = unitHours * q;
    const totalFilamentCost = unitFilamentCost * q;
    const totalElectricityCost = unitElectricityCost * q;
    const totalInsumosCost = unitInsumosCost * q;
    const totalDepreciationCost = unitDepreciationCost * q;

    // Embalagem do kit: se caixa única, cobra uma embalagem com leve margem para volume; se individual, cobra N vezes
    const effectivePackagingCost = batchPackaging === 'single'
      ? (q === 1 ? unitPackagingCost : Math.round((unitPackagingCost * 1.35) * 100) / 100)
      : unitPackagingCost * q;

    const totalProductionCost = totalFilamentCost + totalElectricityCost + effectivePackagingCost + totalInsumosCost + totalDepreciationCost;

    return {
      quantity: q,
      unitWeightGrams: weight,
      totalWeightGrams,
      unitPrintHours: unitHours,
      totalPrintHours,
      unitFilamentCost,
      totalFilamentCost,
      unitElectricityCost,
      totalElectricityCost,
      unitPackagingCost,
      effectivePackagingCost,
      unitInsumosCost,
      totalInsumosCost,
      unitDepreciationCost,
      totalDepreciationCost,
      unitProductionCost,
      totalProductionCost
    };
  }

  /**
   * Calcula as duas recomendações de preço ("Bom Preço" e "Preço Ideal") para venda na internet
   */
  computeSmartRecommendations(inputs, quantity = 1, batchPackaging = 'single') {
    const q = Math.max(1, parseInt(quantity, 10) || 1);
    const prod = this.computeProductionEquation(inputs, q, batchPackaging);

    if (prod.totalWeightGrams <= 0 && prod.totalPrintHours <= 0) {
      return {
        production: prod,
        goodPrice: { price: 0, netProfit: 0, netMarginPercent: 0, unitProfit: 0, targetMargin: 38 },
        idealPrice: { price: 0, netProfit: 0, netMarginPercent: 0, unitProfit: 0, targetMargin: 52 }
      };
    }

    const kitInputs = {
      ...inputs,
      weightGrams: prod.totalWeightGrams,
      printHours: Math.floor(prod.totalPrintHours),
      printMinutes: Math.round((prod.totalPrintHours % 1) * 60),
      packagingCost: prod.effectivePackagingCost,
      extraInsumosCost: prod.totalInsumosCost,
      machineHourCost: inputs.machineHourCost
    };

    // 1. Bom Preço para Internet (Giro Rápido / Competitivo): ~38% de margem líquida
    const rawGood = this.findPriceForTargetMargin(38, kitInputs);
    const goodPrice = this.roundCommercialPrice(rawGood, kitInputs);
    const resultGood = this.computeCostsForPrice(goodPrice, kitInputs);

    // 2. Preço Ideal (Margem Máxima Recomendada 3D): ~52% de margem líquida
    const rawIdeal = this.findPriceForTargetMargin(52, kitInputs);
    const idealPrice = this.roundCommercialPrice(rawIdeal, kitInputs);
    const resultIdeal = this.computeCostsForPrice(idealPrice, kitInputs);

    return {
      production: prod,
      goodPrice: {
        price: goodPrice,
        netProfit: resultGood.netProfit,
        netMarginPercent: resultGood.netMarginPercent,
        unitProfit: resultGood.netProfit / q,
        targetMargin: 38
      },
      idealPrice: {
        price: idealPrice,
        netProfit: resultIdeal.netProfit,
        netMarginPercent: resultIdeal.netMarginPercent,
        unitProfit: resultIdeal.netProfit / q,
        targetMargin: 52
      }
    };
  }

  /**
   * Cálculo de Promoção com Lucro Preservado
   * Preço a anunciar = Preço normal / (1 - desconto)
   */
  calculatePromotion(effectivePrice, discountPercent) {
    const discount = Number(discountPercent) / 100;
    if (discount <= 0 || discount >= 0.99) {
      return {
        announcedPrice: effectivePrice,
        customerPays: effectivePrice,
        discountPercent: 0,
        discountValue: 0
      };
    }

    const announcedPrice = effectivePrice / (1 - discount);
    const discountValue = announcedPrice - effectivePrice;

    return {
      announcedPrice: Math.round(announcedPrice * 100) / 100,
      customerPays: effectivePrice,
      discountPercent: Number(discountPercent),
      discountValue: Math.round(discountValue * 100) / 100
    };
  }

  /**
   * Avalia a saúde da margem de lucro
   */
  getMarginClassification(marginPercent) {
    if (marginPercent >= 45) {
      return { label: 'Excelente', level: 'excellent', color: '#00e5a0', bg: 'rgba(0, 229, 160, 0.15)' };
    } else if (marginPercent >= 25) {
      return { label: 'Saudável', level: 'good', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' };
    } else if (marginPercent >= 10) {
      return { label: 'Atenção (Baixa)', level: 'warning', color: '#ffb020', bg: 'rgba(255, 176, 32, 0.15)' };
    } else if (marginPercent > 0) {
      return { label: 'Crítica', level: 'critical', color: '#ff3f5e', bg: 'rgba(255, 63, 94, 0.15)' };
    } else {
      return { label: 'Prejuízo', level: 'danger', color: '#ff3f5e', bg: 'rgba(255, 63, 94, 0.25)' };
    }
  }

  /**
   * Projeção de Capacidade Produtiva
   */
  calculateProductionCapacity(netProfit, salePrice, printHoursTotal, dailyWorkingHours = 20) {
    const hours = Math.max(0.1, printHoursTotal);
    const dailyHours = Math.max(1, Math.min(24, Number(dailyWorkingHours)));

    const profitPerHour = netProfit / hours;
    const piecesPerDay = dailyHours / hours;
    const dailyProfit = profitPerHour * dailyHours;
    const dailyRevenue = piecesPerDay * salePrice;

    const monthlyProfit = dailyProfit * 30;
    const monthlyRevenue = dailyRevenue * 30;
    const piecesPerMonth = piecesPerDay * 30;

    return {
      profitPerHour,
      dailyHours,
      piecesPerDay: Math.floor(piecesPerDay * 10) / 10,
      dailyProfit,
      dailyRevenue,
      piecesPerMonth: Math.round(piecesPerMonth),
      monthlyProfit,
      monthlyRevenue
    };
  }

  /**
   * Projeção de Produção em Lote / Pedido de Atacado
   */
  computeBatchMetrics(unitPrice, quantity, inputs, batchPackaging = 'single', batchDiscountPercent = 0) {
    const q = Math.max(1, parseInt(quantity, 10) || 1);
    const discountRate = Math.max(0, Math.min(80, Number(batchDiscountPercent) || 0)) / 100;
    
    // Preço unitário com desconto comercial
    const discountedUnitPrice = unitPrice * (1 - discountRate);
    const totalBatchPrice = discountedUnitPrice * q;

    // Ajusta parâmetros de produção para o lote inteiro
    const totalGrams = (Number(inputs.weightGrams) || 0) * q;
    const totalFilamentKg = totalGrams / 1000;
    const spoolsEstimated = Math.max(1, Math.ceil(totalFilamentKg));

    const unitHours = Math.max(0.01, (Number(inputs.printHours) || 0) + (Number(inputs.printMinutes) || 0) / 60);
    const totalBatchHours = unitHours * q;

    // Embalagem do lote: se 'single', cobra 1x embalagem (ou leve acréscimo para caixa maior)
    // Se 'individual', cada peça tem sua embalagem individual
    const singlePackCost = Number(inputs.packagingCost) || 0;
    const effectivePackagingCost = batchPackaging === 'single'
      ? (q === 1 ? singlePackCost : singlePackCost * 1.5)
      : singlePackCost * q;

    // Executa o cálculo considerando o lote como um pedido único
    const batchInputs = {
      ...inputs,
      weightGrams: totalGrams,
      printHours: Math.floor(totalBatchHours),
      printMinutes: Math.round((totalBatchHours % 1) * 60),
      packagingCost: effectivePackagingCost,
      extraInsumosCost: (Number(inputs.extraInsumosCost) || 0) * q,
      machineHourCost: inputs.machineHourCost
    };

    const batchResult = this.computeCostsForPrice(totalBatchPrice, batchInputs);
    const unitNetProfit = batchResult.netProfit / q;

    return {
      quantity: q,
      batchDiscountPercent,
      discountedUnitPrice,
      totalBatchPrice,
      totalGrams,
      totalFilamentKg: Math.round(totalFilamentKg * 100) / 100,
      spoolsEstimated,
      totalBatchHours: Math.round(totalBatchHours * 10) / 10,
      totalPrintDays: Math.round((totalBatchHours / (Number(inputs.dailyWorkingHours) || 20)) * 10) / 10,
      batchNetProfit: batchResult.netProfit,
      batchNetMarginPercent: batchResult.netMarginPercent,
      unitNetProfit,
      batchDeductions: batchResult.totalDeductions,
      batchMarketplaceFee: batchResult.marketplaceFee,
      batchShippingCost: batchResult.shippingCost,
      batchTaxesCost: batchResult.taxesCost,
      batchProductionCost: batchResult.directProductionCost
    };
  }
}
