import { PRINTER_PROFILES, FILAMENT_PROFILES, MARKETPLACE_CONFIG } from './presets.js';
import { PricingEngine } from './calculator.js';
import { GCodeParser } from './gcodeParser.js';

// Inicialização da engine de cálculo
const engine = new PricingEngine();

// Estado da aplicação (Inicia ZERADO até o usuário subir um arquivo ou digitar dados)
const state = {
  marketplaceKey: 'ml_premium',
  calcMode: 'margin', // 'margin' ou 'price'
  productName: '',
  salePrice: 0,
  targetMargin: 50.0,
  weightGrams: 0,
  filamentType: 'pla',
  filamentPriceKg: 80.00,
  printHours: 0,
  printMinutes: 0,
  printerId: 'bambu-p1s',
  printerWatts: 120,
  costPerKwh: 0.85,
  packagingCost: 1.50,
  machineHourCost: 0.50,
  extraInsumosCost: 0.00,
  taxPercent: 6.0,
  lossMarginPercent: 5.0,
  isCpfShopee: false,
  paymentMethodDirect: 'pix',
  cardFeePercentDirect: 3.5,
  dailyWorkingHours: 20,
  promoDiscountPercent: 10.0,
  customShipping: null,
  packageLengthCm: 0,
  packageWidthCm: 0,
  packageHeightCm: 0,
  packageExtraGrams: 0,
  fileUploaded: false,
  quantity: 1,
  batchPackagingType: 'single'
};

// Histórico de cálculos salvos no localStorage (isolado por usuário logado)
function getHistoryStorageKey() {
  try {
    const match = document.cookie.match(/(?:^|;\s*)precificadora_uid=([^;]+)/);
    const uid = match ? decodeURIComponent(match[1]).trim() : '';
    return uid ? `precificadora3d_history:${uid}` : 'precificadora3d_history:anon';
  } catch {
    return 'precificadora3d_history:anon';
  }
}

let savedCalculations = [];
try {
  // Remove chave antiga global para que novos usuários sempre iniciem com histórico zerado
  localStorage.removeItem('precificadora3d_history');
  const localHistory = localStorage.getItem(getHistoryStorageKey());
  if (localHistory) savedCalculations = JSON.parse(localHistory);
} catch (e) {
  console.warn('Erro ao carregar histórico:', e);
}

// Elementos DOM
const elements = {
  // Tabs dos Marketplaces
  mpTabs: document.querySelectorAll('.mp-tab'),
  mlSubOptions: document.getElementById('ml-sub-options'),
  shopeeSubOptions: document.getElementById('shopee-sub-options'),
  diretaSubOptions: document.getElementById('direta-sub-options'),
  shopeeCpfToggle: document.getElementById('shopee-cpf-toggle'),
  mlCustomShippingInput: document.getElementById('ml-custom-shipping-input'),
  mlShippingMetaBox: document.getElementById('ml-shipping-meta-box'),
  mlPkgLength: document.getElementById('ml-pkg-length'),
  mlPkgWidth: document.getElementById('ml-pkg-width'),
  mlPkgHeight: document.getElementById('ml-pkg-height'),
  mlPkgExtraGrams: document.getElementById('ml-pkg-extra-grams'),
  mlStepAlert: document.getElementById('ml-step-alert'),
  mlStepAlertText: document.getElementById('ml-step-alert-text'),
  btnApplyMlStep: document.getElementById('btn-apply-ml-step'),
  diretaCardFeeBox: document.getElementById('direta-card-fee-box'),
  cardFeeInput: document.getElementById('card-fee-input'),

  // Modos de Precificação (Margem % vs Preço R$)
  modePriceBtn: document.getElementById('mode-price-btn'),
  modeMarginBtn: document.getElementById('mode-margin-btn'),
  priceInputGroup: document.getElementById('price-input-group'),
  marginInputGroup: document.getElementById('margin-input-group'),
  marginPills: document.querySelectorAll('.margin-pill'),
  pricePills: document.querySelectorAll('.price-pill'),

  // Inputs da Peça & Oficina
  productNameInput: document.getElementById('product-name-input'),
  salePriceInput: document.getElementById('sale-price-input'),
  targetMarginInput: document.getElementById('target-margin-input'),
  weightInput: document.getElementById('weight-input'),
  filamentSelect: document.getElementById('filament-select'),
  filamentPriceInput: document.getElementById('filament-price-input'),
  hoursInput: document.getElementById('hours-input'),
  minutesInput: document.getElementById('minutes-input'),
  printerSelect: document.getElementById('printer-select'),
  printerWattsInput: document.getElementById('printer-watts-input'),
  wattsRow: document.getElementById('watts-row'),
  kwhCostInput: document.getElementById('kwh-cost-input'),
  packagingInput: document.getElementById('packaging-input'),
  insumosInput: document.getElementById('insumos-input'),
  machineCostInput: document.getElementById('machine-cost-input'),
  taxPercentInput: document.getElementById('tax-percent-input'),
  lossPercentInput: document.getElementById('loss-percent-input'),
  prodFilamentLabel: document.getElementById('prod-filament-label'),

  // G-Code & 3MF Dropzone
  uploadModeTabs: document.querySelectorAll('.upload-mode-tab'),
  gcodeDropzone: document.getElementById('gcode-dropzone'),
  gcodeFileInput: document.getElementById('gcode-file-input'),
  btnBrowseGcode: document.getElementById('btn-browse-gcode'),
  dropzoneTitleText: document.getElementById('dropzone-title-text'),
  dropzoneSubText: document.getElementById('dropzone-sub-text'),
  dropzoneStatus: document.getElementById('dropzone-status'),
  dropzoneStatusIcon: document.getElementById('dropzone-status-icon'),
  dropzoneStatusText: document.getElementById('dropzone-status-text'),
  dropzoneTip: document.getElementById('dropzone-tip'),
  multiFilesPanel: document.getElementById('multi-files-panel'),
  multiFilesCount: document.getElementById('multi-files-count'),
  multiFilesTotals: document.getElementById('multi-files-totals'),
  multiFilesList: document.getElementById('multi-files-list'),
  btnAddMoreFiles: document.getElementById('btn-add-more-files'),
  btnClearFiles: document.getElementById('btn-clear-files'),

  // Formação de Kits / Lote
  batchQtyInput: document.getElementById('batch-qty-input'),
  batchPills: document.querySelectorAll('.batch-pill'),
  batchActiveBadge: document.getElementById('batch-active-badge'),

  // Equação do Custo de Fabricação (Passo 1)
  prodEquationBox: document.getElementById('prod-equation-box'),
  prodEquationBadge: document.getElementById('prod-equation-badge'),
  prodTotalCost: document.getElementById('prod-total-cost'),
  prodFilamentCost: document.getElementById('prod-filament-cost'),
  prodEnergyCost: document.getElementById('prod-energy-cost'),
  prodPackCost: document.getElementById('prod-pack-cost'),
  prodDeprecCost: document.getElementById('prod-deprec-cost'),
  prodUnitHint: document.getElementById('prod-unit-hint'),

  // Card DETALHAMENTO (Fluxo em Cascata & Resultado Financeiro - Passo 3)
  detCard: document.getElementById('detalhamento-card'),
  detSalePrice: document.getElementById('result-sale-price'),
  resultSalePrice: document.getElementById('result-sale-price'),
  netProfitBig: document.getElementById('net-profit-big'),
  netMarginBig: document.getElementById('net-margin-big'),
  marginBadge: document.getElementById('margin-badge'),
  pricingCostFabricacao: document.getElementById('pricing-cost-fabricacao'),
  pricingCostTaxas: document.getElementById('pricing-cost-taxas'),
  pricingLucroResumo: document.getElementById('pricing-lucro-resumo'),

  detTaxaDeduction: document.getElementById('det-taxa-deduction'),
  detTaxaPercent: document.getElementById('det-taxa-percent'),
  detTaxaBalance: document.getElementById('det-taxa-balance'),
  detImpostoDeduction: document.getElementById('det-imposto-deduction'),
  detImpostoPercent: document.getElementById('det-imposto-percent'),
  detImpostoBalance: document.getElementById('det-imposto-balance'),
  detEnergiaDeduction: document.getElementById('det-energia-deduction'),
  detEnergiaPercent: document.getElementById('det-energia-percent'),
  detEnergiaBalance: document.getElementById('det-energia-balance'),
  detFilamentoDeduction: document.getElementById('det-filamento-deduction'),
  detFilamentoPercent: document.getElementById('det-filamento-percent'),
  detFilamentoBalance: document.getElementById('det-filamento-balance'),
  cascadeRowPerda: document.getElementById('cascade-row-perda'),
  detPerdaLabel: document.getElementById('det-perda-label'),
  detPerdaDeduction: document.getElementById('det-perda-deduction'),
  detPerdaPercent: document.getElementById('det-perda-percent'),
  detPerdaBalance: document.getElementById('det-perda-balance'),
  detEmbalagemDeduction: document.getElementById('det-embalagem-deduction'),
  detEmbalagemPercent: document.getElementById('det-embalagem-percent'),
  detEmbalagemBalance: document.getElementById('det-embalagem-balance'),
  cascadeRowInsumos: document.getElementById('cascade-row-insumos'),
  detInsumosDeduction: document.getElementById('det-insumos-deduction'),
  detInsumosPercent: document.getElementById('det-insumos-percent'),
  detInsumosBalance: document.getElementById('det-insumos-balance'),
  cascadeRowDepreciacao: document.getElementById('cascade-row-depreciacao'),
  detDepreciacaoDeduction: document.getElementById('det-depreciacao-deduction'),
  detDepreciacaoPercent: document.getElementById('det-depreciacao-percent'),
  detDepreciacaoBalance: document.getElementById('det-depreciacao-balance'),
  detTotalCustos: document.getElementById('det-total-custos'),
  detEnergiaFilamento: document.getElementById('det-energia-filamento'),
  detLucroHourly: document.getElementById('det-lucro-hourly'),
  detCapDiario: document.getElementById('det-cap-diario'),
  detCapMensal: document.getElementById('det-cap-mensal'),
  detChannelHeader: document.getElementById('det-channel-header'),
  detChannelRow1Label: document.getElementById('det-channel-row1-label'),
  detChannelRow1Val: document.getElementById('det-channel-row1-val'),
  detChannelRow2Label: document.getElementById('det-channel-row2-label'),
  detChannelRow2Val: document.getElementById('det-channel-row2-val'),
  btnSaveDetalhamento: document.getElementById('btn-save-detalhamento'),

  // Sugestões Rápidas (Bom Preço vs Preço Ideal)
  cardGoodPrice: document.getElementById('card-good-price'),
  smartGoodPrice: document.getElementById('smart-good-price'),
  smartGoodProfit: document.getElementById('smart-good-profit'),
  smartGoodMargin: document.getElementById('smart-good-margin'),
  btnUseGoodPrice: document.getElementById('btn-use-good-price'),
  tagGoodActive: document.getElementById('tag-good-active'),

  cardIdealPrice: document.getElementById('card-ideal-price'),
  smartIdealPrice: document.getElementById('smart-ideal-price'),
  smartIdealProfit: document.getElementById('smart-ideal-profit'),
  smartIdealMargin: document.getElementById('smart-ideal-margin'),
  btnUseIdealPrice: document.getElementById('btn-use-ideal-price'),
  tagIdealActive: document.getElementById('tag-ideal-active'),

  // Gráfico Donut SVG (Passo 4)
  donutSvg: document.getElementById('donut-svg'),
  donutCenterVal: document.getElementById('donut-center-val'),
  donutCenterLbl: document.getElementById('donut-center-lbl'),
  donutLegend: document.getElementById('donut-legend'),
  donutBadgeStatus: document.getElementById('donut-badge-status'),

  // Tabela Comparativa de Canais (Passo 5)
  matrixBody: document.getElementById('matrix-body'),

  // Estratégia de Promoção com Lucro Preservado (Passo 6)
  promoDiscountInput: document.getElementById('promo-discount-input'),
  promoPills: document.querySelectorAll('.promo-pill'),
  promoAnnouncedPrice: document.getElementById('promo-announced-price'),
  promoCustomerPays: document.getElementById('promo-customer-pays'),
  promoTagline: document.getElementById('promo-tagline'),

  // Mobile Sticky Bar
  mobileStickyBar: document.getElementById('mobile-sticky-bar'),
  mobileChannelTag: document.getElementById('mobile-channel-tag'),
  mobileProfitVal: document.getElementById('mobile-profit-val'),
  mobileMarginBadge: document.getElementById('mobile-margin-badge'),
  mobileBtnDetails: document.getElementById('mobile-btn-details'),
  mobileBtnSave: document.getElementById('mobile-btn-save'),

  // Botões & Modais
  resetCalcBtn: document.getElementById('btn-reset-calc'),
  quickResetBtn: document.getElementById('btn-quick-reset'),
  saveCalcBtn: document.getElementById('btn-save-calc'),
  copySummaryBtn: document.getElementById('btn-copy-summary'),
  historyBtn: document.getElementById('btn-history'),
  historyModal: document.getElementById('history-modal'),
  closeHistoryBtn: document.getElementById('close-history-modal'),
  historyList: document.getElementById('history-list'),
  historySearchInput: document.getElementById('history-search-input'),
  historyChannelFilter: document.getElementById('history-channel-filter'),
  historySortSelect: document.getElementById('history-sort-select'),
  btnExportHistoryCsv: document.getElementById('btn-export-history-csv'),
  btnPrintHistoryPdf: document.getElementById('btn-print-history-pdf'),
  btnClearAllHistory: document.getElementById('btn-clear-all-history'),
  histStatCount: document.getElementById('hist-stat-count'),
  histStatAvgCost: document.getElementById('hist-stat-avg-cost'),
  histStatAvgProfit: document.getElementById('hist-stat-avg-profit'),
  histStatAvgMargin: document.getElementById('hist-stat-avg-margin'),

  prefsBtn: document.getElementById('btn-prefs'),
  prefsModal: document.getElementById('prefs-modal'),
  closePrefsBtn: document.getElementById('close-prefs-modal'),
  savePrefsBtn: document.getElementById('save-prefs-btn'),
  prefPrinterSelect: document.getElementById('pref-printer-select'),
  prefKwhInput: document.getElementById('pref-kwh-input'),
  prefTaxInput: document.getElementById('pref-tax-input'),
  prefPackagingInput: document.getElementById('pref-packaging-input'),
  prefLossInput: document.getElementById('pref-loss-input'),

  toastContainer: document.getElementById('toast-container')
};

// Popula os selects com perfis pré-configurados
function initializeSelectors() {
  if (elements.printerSelect) {
    elements.printerSelect.innerHTML = PRINTER_PROFILES.map(p => 
      `<option value="${p.id}">${p.name} (${p.watts}W)</option>`
    ).join('');
  }

  if (elements.prefPrinterSelect && elements.printerSelect) {
    elements.prefPrinterSelect.innerHTML = elements.printerSelect.innerHTML;
  }

  if (elements.filamentSelect) {
    elements.filamentSelect.innerHTML = FILAMENT_PROFILES.map(f => 
      `<option value="${f.id}">${f.name}</option>`
    ).join('');
  }

  // Aplica preferências salvas pelo usuário
  const prefs = engine.preferences;
  if (prefs.defaultPrinterId) {
    state.printerId = prefs.defaultPrinterId;
    if (elements.printerSelect) elements.printerSelect.value = prefs.defaultPrinterId;
    if (elements.prefPrinterSelect) elements.prefPrinterSelect.value = prefs.defaultPrinterId;
    const p = PRINTER_PROFILES.find(x => x.id === prefs.defaultPrinterId);
    if (p) state.printerWatts = p.watts;
  }
  if (prefs.defaultKwhCost) {
    state.costPerKwh = prefs.defaultKwhCost;
    if (elements.kwhCostInput) elements.kwhCostInput.value = prefs.defaultKwhCost;
    if (elements.prefKwhInput) elements.prefKwhInput.value = prefs.defaultKwhCost;
  }
  if (prefs.defaultTaxPercent) {
    state.taxPercent = prefs.defaultTaxPercent;
    if (elements.taxPercentInput) elements.taxPercentInput.value = prefs.defaultTaxPercent;
    if (elements.prefTaxInput) elements.prefTaxInput.value = prefs.defaultTaxPercent;
  }
  if (prefs.defaultPackagingCost !== undefined) {
    state.packagingCost = prefs.defaultPackagingCost;
    if (elements.packagingInput) elements.packagingInput.value = prefs.defaultPackagingCost;
    if (elements.prefPackagingInput) elements.prefPackagingInput.value = prefs.defaultPackagingCost;
  }
  const defaultLoss =
    prefs.defaultLossPercent !== undefined && prefs.defaultLossPercent !== null && prefs.defaultLossPercent !== ''
      ? Number(prefs.defaultLossPercent)
      : 5.0;
  state.lossMarginPercent = defaultLoss;
  if (elements.lossPercentInput) elements.lossPercentInput.value = defaultLoss;
  if (elements.prefLossInput) elements.prefLossInput.value = defaultLoss;
  if (elements.prodFilamentLabel) {
    elements.prodFilamentLabel.textContent = defaultLoss > 0
      ? `🧵 Filamento (+${defaultLoss}% perda)`
      : '🧵 Filamento';
  }
}

// Exibe notificação flutuante tipo Toast
function showToast(message, icon = '✓') {
  if (!elements.toastContainer) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
  elements.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Sincroniza dados da tela para o objeto state
function syncStateFromInputs() {
  if (elements.productNameInput) state.productName = elements.productNameInput.value.trim() || 'Peça Impressa 3D';
  if (elements.weightInput) state.weightGrams = parseFloat(elements.weightInput.value) || 0;
  if (elements.filamentPriceInput) state.filamentPriceKg = parseFloat(elements.filamentPriceInput.value) || 80.00;
  if (elements.hoursInput) state.printHours = parseInt(elements.hoursInput.value, 10) || 0;
  if (elements.minutesInput) state.printMinutes = parseInt(elements.minutesInput.value, 10) || 0;
  if (elements.kwhCostInput) state.costPerKwh = parseFloat(elements.kwhCostInput.value) || 0.85;
  if (elements.packagingInput) {
    const rawPack = elements.packagingInput.value.trim();
    state.packagingCost = rawPack === '' ? 0 : Math.max(0, parseFloat(rawPack) || 0);
  }
  if (elements.insumosInput) state.extraInsumosCost = Math.max(0, parseFloat(elements.insumosInput.value) || 0);
  if (elements.machineCostInput) {
    const rawMach = elements.machineCostInput.value.trim();
    state.machineHourCost = rawMach === '' ? 0 : Math.max(0, parseFloat(rawMach) || 0);
  }
  if (elements.taxPercentInput) state.taxPercent = parseFloat(elements.taxPercentInput.value) || 0;
  if (elements.lossPercentInput) {
    const rawLoss = elements.lossPercentInput.value.trim();
    state.lossMarginPercent = rawLoss === '' ? 5.0 : Math.max(0, parseFloat(rawLoss) || 0);
  }
  if (elements.prodFilamentLabel) {
    elements.prodFilamentLabel.textContent =
      state.lossMarginPercent > 0
        ? `🧵 Filamento (+${state.lossMarginPercent}% perda)`
        : '🧵 Filamento';
  }

  // Lote / Kit
  if (elements.batchQtyInput) state.quantity = parseInt(elements.batchQtyInput.value, 10) || 1;

  if (state.printerId === 'custom' && elements.printerWattsInput) {
    state.printerWatts = parseFloat(elements.printerWattsInput.value) || 120;
  }

  // Ajustes Finos de Taxas 2026
  if (elements.shopeeCpfToggle) {
    state.isCpfShopee = elements.shopeeCpfToggle.checked;
  }
  if (elements.cardFeeInput) {
    state.cardFeePercentDirect = parseFloat(elements.cardFeeInput.value) || 3.5;
  }
  if (elements.mlCustomShippingInput) {
    const v = elements.mlCustomShippingInput.value.trim();
    state.customShipping = v !== '' ? parseFloat(v) : null;
  }
  if (elements.mlPkgLength) state.packageLengthCm = parseFloat(elements.mlPkgLength.value) || 0;
  if (elements.mlPkgWidth) state.packageWidthCm = parseFloat(elements.mlPkgWidth.value) || 0;
  if (elements.mlPkgHeight) state.packageHeightCm = parseFloat(elements.mlPkgHeight.value) || 0;
  if (elements.mlPkgExtraGrams) state.packageExtraGrams = parseFloat(elements.mlPkgExtraGrams.value) || 0;
  if (elements.promoDiscountInput) {
    state.promoDiscountPercent = parseFloat(elements.promoDiscountInput.value) || 10.0;
  }

  if (state.calcMode === 'price') {
    if (elements.salePriceInput) state.salePrice = parseFloat(elements.salePriceInput.value) || 0;
  } else {
    if (elements.targetMarginInput) state.targetMargin = parseFloat(elements.targetMarginInput.value) || 0;
  }
}

// Verifica se há especificações de produção da peça preenchidas
function hasActiveSpecs(s) {
  return (s.weightGrams > 0) || (s.printHours > 0 || s.printMinutes > 0) || s.fileUploaded;
}

// Verifica se há produto ativo para calcular
function hasActiveProduct(s) {
  const hasSpecs = hasActiveSpecs(s);
  if (!hasSpecs) return false;
  return s.calcMode === 'margin' ? (s.targetMargin > 0) : (s.salePrice > 0);
}

// Renderiza os cálculos e atualiza a interface de forma clara e direta
function updateCalculations() {
  syncStateFromInputs();
  const specsActive = hasActiveSpecs(state);

  // 1. Equação do Custo de Fabricação (Unitário ou Kit)
  const prodEq = engine.computeProductionEquation(state, state.quantity, state.batchPackagingType);
  const smartRecs = engine.computeSmartRecommendations(state, state.quantity, state.batchPackagingType);

  // Atualiza painel do Passo 1 (Custo Total de Fabricação)
  if (elements.prodTotalCost) {
    elements.prodTotalCost.textContent = engine.formatCurrency(specsActive ? prodEq.totalProductionCost : 0);
  }
  if (elements.prodFilamentCost) {
    elements.prodFilamentCost.textContent = engine.formatCurrency(specsActive ? prodEq.totalFilamentCost : 0);
  }
  if (elements.prodEnergyCost) {
    elements.prodEnergyCost.textContent = engine.formatCurrency(specsActive ? prodEq.totalElectricityCost : 0);
  }
  if (elements.prodPackCost) {
    elements.prodPackCost.textContent = engine.formatCurrency(specsActive ? (prodEq.effectivePackagingCost + prodEq.totalInsumosCost) : 0);
  }
  if (elements.prodDeprecCost) {
    elements.prodDeprecCost.textContent = engine.formatCurrency(specsActive ? prodEq.totalDepreciationCost : 0);
  }
  if (elements.prodEquationBadge) {
    elements.prodEquationBadge.textContent = state.quantity > 1 
      ? `KIT COM ${state.quantity} UNIDADES (${state.quantity}x)` 
      : '1 UNIDADE';
  }
  if (elements.prodUnitHint) {
    if (specsActive && state.quantity > 1) {
      elements.prodUnitHint.style.display = 'block';
      elements.prodUnitHint.textContent = `Equivale a ${engine.formatCurrency(prodEq.unitProductionCost)} de custo de fabricação por peça`;
    } else {
      elements.prodUnitHint.style.display = 'none';
    }
  }

  // Sincroniza visualmente as pills de Kit/Quantidade
  if (elements.batchPills) {
    elements.batchPills.forEach(p => {
      const pQty = parseInt(p.getAttribute('data-qty'), 10);
      p.classList.toggle('active', pQty === state.quantity);
    });
  }

  // 2. Atualiza Cards Inteligentes de Precificação (Bom Preço vs Preço Ideal)
  if (elements.smartGoodPrice) {
    elements.smartGoodPrice.textContent = engine.formatCurrency(specsActive ? smartRecs.goodPrice.price : 0);
  }
  if (elements.smartGoodProfit) {
    elements.smartGoodProfit.textContent = engine.formatCurrency(specsActive ? smartRecs.goodPrice.netProfit : 0);
  }
  if (elements.smartGoodMargin) {
    elements.smartGoodMargin.textContent = specsActive ? engine.formatPercent(smartRecs.goodPrice.netMarginPercent) : '0,0%';
  }

  if (elements.smartIdealPrice) {
    elements.smartIdealPrice.textContent = engine.formatCurrency(specsActive ? smartRecs.idealPrice.price : 0);
  }
  if (elements.smartIdealProfit) {
    elements.smartIdealProfit.textContent = engine.formatCurrency(specsActive ? smartRecs.idealPrice.netProfit : 0);
  }
  if (elements.smartIdealMargin) {
    elements.smartIdealMargin.textContent = specsActive ? engine.formatPercent(smartRecs.idealPrice.netMarginPercent) : '0,0%';
  }

  const isActive = hasActiveProduct(state);

  // --- ESTADO ZERADO (Aguardando dados da peça) ---
  if (!isActive) {
    if (elements.detCard) elements.detCard.classList.add('is-zeroed');
    if (elements.resultSalePrice) elements.resultSalePrice.textContent = 'R$ 0,00';
    if (elements.netProfitBig) {
      elements.netProfitBig.textContent = 'R$ 0,00';
      elements.netProfitBig.style.color = 'var(--text-muted)';
    }
    if (elements.netMarginBig) {
      elements.netMarginBig.textContent = '0.0%';
      elements.netMarginBig.style.color = 'var(--text-muted)';
    }
    if (elements.marginBadge) {
      elements.marginBadge.textContent = 'Aguardando';
      elements.marginBadge.style.color = 'var(--text-dim)';
      elements.marginBadge.style.backgroundColor = 'rgba(255, 255, 255, 0.06)';
    }

    if (elements.detTaxaDeduction) elements.detTaxaDeduction.textContent = '- R$ 0,00';
    if (elements.detTaxaPercent) elements.detTaxaPercent.textContent = '0.0%';
    if (elements.detTaxaBalance) elements.detTaxaBalance.textContent = '= R$ 0,00';

    if (elements.detImpostoDeduction) elements.detImpostoDeduction.textContent = '- R$ 0,00';
    if (elements.detImpostoPercent) elements.detImpostoPercent.textContent = '0.0%';
    if (elements.detImpostoBalance) elements.detImpostoBalance.textContent = '= R$ 0,00';

    if (elements.detEnergiaDeduction) elements.detEnergiaDeduction.textContent = '- R$ 0,00';
    if (elements.detEnergiaPercent) elements.detEnergiaPercent.textContent = '0.0%';
    if (elements.detEnergiaBalance) elements.detEnergiaBalance.textContent = '= R$ 0,00';

    if (elements.detFilamentoDeduction) elements.detFilamentoDeduction.textContent = '- R$ 0,00';
    if (elements.detFilamentoPercent) elements.detFilamentoPercent.textContent = '0.0%';
    if (elements.detFilamentoBalance) elements.detFilamentoBalance.textContent = '= R$ 0,00';
    if (elements.cascadeRowPerda) elements.cascadeRowPerda.style.display = 'none';

    if (elements.detEmbalagemDeduction) elements.detEmbalagemDeduction.textContent = '- R$ 0,00';
    if (elements.detEmbalagemPercent) elements.detEmbalagemPercent.textContent = '0.0% do preço';
    if (elements.detEmbalagemBalance) elements.detEmbalagemBalance.textContent = '= R$ 0,00';
    if (elements.cascadeRowInsumos) elements.cascadeRowInsumos.style.display = 'none';
    if (elements.cascadeRowDepreciacao) elements.cascadeRowDepreciacao.style.display = 'none';

    if (elements.detTotalCustos) elements.detTotalCustos.textContent = 'R$ 0,00';
    if (elements.detEnergiaFilamento) elements.detEnergiaFilamento.textContent = 'R$ 0,00';
    if (elements.detLucroHourly) elements.detLucroHourly.textContent = 'R$ 0,00/hora';

    if (elements.detCapDiario) elements.detCapDiario.textContent = 'R$ 0,00';
    if (elements.detCapMensal) elements.detCapMensal.textContent = 'R$ 0,00';

    if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = 'R$ 0,00';
    if (elements.detChannelRow2Val) elements.detChannelRow2Val.textContent = 'R$ 0,00';

    if (elements.pricingCostFabricacao) elements.pricingCostFabricacao.textContent = 'R$ 0,00';
    if (elements.pricingCostTaxas) elements.pricingCostTaxas.textContent = 'R$ 0,00';
    if (elements.pricingLucroResumo) {
      elements.pricingLucroResumo.textContent = 'R$ 0,00';
      elements.pricingLucroResumo.style.color = 'var(--text-muted)';
    }

    if (elements.batchActiveBadge) elements.batchActiveBadge.style.display = 'none';
    if (elements.cardGoodPrice) elements.cardGoodPrice.classList.remove('active');
    if (elements.tagGoodActive) elements.tagGoodActive.style.display = 'none';
    if (elements.cardIdealPrice) elements.cardIdealPrice.classList.remove('active');
    if (elements.tagIdealActive) elements.tagIdealActive.style.display = 'none';
    if (elements.mlStepAlert) elements.mlStepAlert.style.display = 'none';
    if (elements.mlShippingMetaBox) {
      elements.mlShippingMetaBox.classList.remove('is-cubed');
      elements.mlShippingMetaBox.textContent =
        'Tabela 2026 (Verde/Líder · Full/Coleta/Agências) · Informe peso ou arquivo para calcular a faixa exata.';
    }

    // Reseta Donut, Matriz e Promoção para o estado de espera
    renderDonutChart(null, 0, false);
    renderMultiChannelMatrix(0, false);
    updatePromoCalculation(0, null, false);

    if (elements.mobileStickyBar) {
      if (elements.mobileProfitVal) {
        elements.mobileProfitVal.textContent = 'R$ 0,00';
        elements.mobileProfitVal.style.color = 'var(--text-muted)';
      }
      if (elements.mobileMarginBadge) {
        elements.mobileMarginBadge.textContent = '0.0%';
        elements.mobileMarginBadge.style.color = 'var(--text-muted)';
      }
    }
    return;
  }

  // --- ESTADO ATIVO: CÁLCULO PRECISO & DIRETO ---
  const kitInputs = {
    ...state,
    weightGrams: prodEq.totalWeightGrams,
    printHours: Math.floor(prodEq.totalPrintHours),
    printMinutes: Math.round((prodEq.totalPrintHours % 1) * 60),
    packagingCost: prodEq.effectivePackagingCost,
    extraInsumosCost: prodEq.totalInsumosCost,
    machineHourCost: state.machineHourCost
  };

  let effectivePrice = state.salePrice;

  // Se o usuário quer definir pela Margem (ex: 30%, 40%, 50%), calcula o preço exato que cobre tudo:
  if (state.calcMode === 'margin') {
    effectivePrice = engine.findPriceForTargetMargin(state.targetMargin, kitInputs);
    state.salePrice = effectivePrice;
    if (elements.salePriceInput) elements.salePriceInput.value = effectivePrice > 0 ? effectivePrice.toFixed(2) : '';
  }

  // Calcula comissão, taxas fixas, frete, imposto e lucro líquido
  const result = engine.computeCostsForPrice(effectivePrice, kitInputs);

  if (elements.detCard) elements.detCard.classList.remove('is-zeroed');

  // 1. Atualiza Preço de Venda
  if (elements.resultSalePrice) {
    elements.resultSalePrice.textContent = engine.formatCurrency(effectivePrice);
  }

  // 2. Cálculo dos 5 nós da Cascata de Deduções (Idêntico ao demonstrativo financeiro real)
  // a) Taxa marketplace + frete
  const taxaCost = result.marketplaceFee + result.shippingCost;
  const taxaPct = effectivePrice > 0 ? (taxaCost / effectivePrice) * 100 : 0;
  const bal1 = Math.max(0, effectivePrice - taxaCost);

  // b) Imposto
  const impostoCost = result.taxesCost;
  const impostoPct = effectivePrice > 0 ? (impostoCost / effectivePrice) * 100 : 0;
  const bal2 = Math.max(0, bal1 - impostoCost);

  // c) Energia elétrica
  const energiaCost = result.electricityCost;
  const energiaPct = effectivePrice > 0 ? (energiaCost / effectivePrice) * 100 : 0;
  const bal3 = Math.max(0, bal2 - energiaCost);

  // d) Filamento puro da peça + e) Perda/falhas (% sobre filamento)
  const filamentoCost = result.filamentCost;
  const rawFilamentoCost = result.rawFilamentCost ?? filamentoCost;
  const perdaCost = result.lossCost ?? 0;
  const perdaPctConfig = result.lossMarginPercent ?? state.lossMarginPercent ?? 5;
  const rawFilamentoPct = effectivePrice > 0 ? (rawFilamentoCost / effectivePrice) * 100 : 0;
  const perdaPctOfPrice = effectivePrice > 0 ? (perdaCost / effectivePrice) * 100 : 0;
  const bal4Raw = Math.max(0, bal3 - rawFilamentoCost);
  const bal4 = Math.max(0, bal4Raw - perdaCost);

  // e) Embalagem (valor fixo puro, separado de insumos e bico/máquina)
  const embalagemCost = result.packagingCost;
  const embalagemPct = effectivePrice > 0 ? (embalagemCost / effectivePrice) * 100 : 0;
  const bal5 = bal4 - embalagemCost;

  // f) Insumos extras (valor fixo)
  const insumosCost = result.insumosCost;
  const insumosPct = effectivePrice > 0 ? (insumosCost / effectivePrice) * 100 : 0;
  const bal6 = bal5 - insumosCost;

  // g) Bico & manutenção / depreciação (R$/hora)
  const depreciacaoCost = result.depreciationCost;
  const depreciacaoPct = effectivePrice > 0 ? (depreciacaoCost / effectivePrice) * 100 : 0;
  const bal7 = bal6 - depreciacaoCost; // exatamente igual a result.netProfit

  // Preenche os nós visuais da cascata
  if (elements.detTaxaDeduction) elements.detTaxaDeduction.textContent = `- ${engine.formatCurrency(taxaCost)}`;
  if (elements.detTaxaPercent) elements.detTaxaPercent.textContent = `${taxaPct.toFixed(1)}% do preço`;
  if (elements.detTaxaBalance) elements.detTaxaBalance.textContent = `= ${engine.formatCurrency(bal1)}`;

  if (elements.detImpostoDeduction) elements.detImpostoDeduction.textContent = `- ${engine.formatCurrency(impostoCost)}`;
  if (elements.detImpostoPercent) elements.detImpostoPercent.textContent = `${impostoPct.toFixed(1)}% sobre venda`;
  if (elements.detImpostoBalance) elements.detImpostoBalance.textContent = `= ${engine.formatCurrency(bal2)}`;

  if (elements.detEnergiaDeduction) elements.detEnergiaDeduction.textContent = `- ${engine.formatCurrency(energiaCost)}`;
  if (elements.detEnergiaPercent) elements.detEnergiaPercent.textContent = `${energiaPct.toFixed(1)}% do preço`;
  if (elements.detEnergiaBalance) elements.detEnergiaBalance.textContent = `= ${engine.formatCurrency(bal3)}`;

  if (elements.detFilamentoDeduction) elements.detFilamentoDeduction.textContent = `- ${engine.formatCurrency(rawFilamentoCost)}`;
  if (elements.detFilamentoPercent) elements.detFilamentoPercent.textContent = `valor da peça · ${rawFilamentoPct.toFixed(1)}% do preço`;
  if (elements.detFilamentoBalance) elements.detFilamentoBalance.textContent = `= ${engine.formatCurrency(bal4Raw)}`;

  if (elements.cascadeRowPerda) {
    const showPerda = perdaPctConfig > 0 || perdaCost > 0;
    elements.cascadeRowPerda.style.display = showPerda ? '' : 'none';
    if (elements.detPerdaLabel) {
      elements.detPerdaLabel.textContent = `Perda / falhas (${Number(perdaPctConfig).toFixed(perdaPctConfig % 1 === 0 ? 0 : 1)}%)`;
    }
    if (elements.detPerdaDeduction) elements.detPerdaDeduction.textContent = `- ${engine.formatCurrency(perdaCost)}`;
    if (elements.detPerdaPercent) {
      elements.detPerdaPercent.textContent = `${Number(perdaPctConfig).toFixed(1)}% sobre filamento · ${perdaPctOfPrice.toFixed(1)}% do preço`;
    }
    if (elements.detPerdaBalance) elements.detPerdaBalance.textContent = `= ${engine.formatCurrency(bal4)}`;
  }

  if (elements.detEmbalagemDeduction) elements.detEmbalagemDeduction.textContent = `- ${engine.formatCurrency(embalagemCost)}`;
  if (elements.detEmbalagemPercent) {
    elements.detEmbalagemPercent.textContent = state.quantity > 1
      ? `fixo (kit) · ${embalagemPct.toFixed(1)}% do preço`
      : `valor fixo · ${embalagemPct.toFixed(1)}% do preço`;
  }
  if (elements.detEmbalagemBalance) elements.detEmbalagemBalance.textContent = `= ${engine.formatCurrency(bal5)}`;

  if (elements.cascadeRowInsumos) {
    elements.cascadeRowInsumos.style.display = insumosCost > 0 ? '' : 'none';
    if (elements.detInsumosDeduction) elements.detInsumosDeduction.textContent = `- ${engine.formatCurrency(insumosCost)}`;
    if (elements.detInsumosPercent) elements.detInsumosPercent.textContent = `valor fixo · ${insumosPct.toFixed(1)}% do preço`;
    if (elements.detInsumosBalance) elements.detInsumosBalance.textContent = `= ${engine.formatCurrency(bal6)}`;
  }

  if (elements.cascadeRowDepreciacao) {
    elements.cascadeRowDepreciacao.style.display = depreciacaoCost > 0 ? '' : 'none';
    if (elements.detDepreciacaoDeduction) elements.detDepreciacaoDeduction.textContent = `- ${engine.formatCurrency(depreciacaoCost)}`;
    if (elements.detDepreciacaoPercent) elements.detDepreciacaoPercent.textContent = `por hora · ${depreciacaoPct.toFixed(1)}% do preço`;
    if (elements.detDepreciacaoBalance) elements.detDepreciacaoBalance.textContent = `= ${engine.formatCurrency(bal7)}`;
  }

  // 3. Total de custos e Energia + Filamento
  if (elements.detTotalCustos) elements.detTotalCustos.textContent = engine.formatCurrency(result.totalDeductions);
  if (elements.detEnergiaFilamento) elements.detEnergiaFilamento.textContent = engine.formatCurrency(energiaCost + filamentoCost);

  // 4. Lucro Líquido Limpo
  if (elements.netProfitBig) {
    elements.netProfitBig.textContent = engine.formatCurrency(result.netProfit);
    elements.netProfitBig.style.color = result.netProfit >= 0 ? '#00e5a0' : 'var(--accent-red)';
  }

  if (elements.netMarginBig) {
    elements.netMarginBig.textContent = `${result.netMarginPercent.toFixed(1)}%`;
    elements.netMarginBig.style.color = result.netProfit >= 0 ? '#00e5a0' : 'var(--accent-red)';
  }

  // Badge de classificação com cores refinadas
  if (elements.marginBadge) {
    if (result.netMarginPercent >= 45) {
      elements.marginBadge.textContent = 'Excelente';
      elements.marginBadge.style.color = '#00e5a0';
      elements.marginBadge.style.backgroundColor = 'rgba(0, 229, 160, 0.18)';
    } else if (result.netMarginPercent >= 25) {
      elements.marginBadge.textContent = 'Boa';
      elements.marginBadge.style.color = '#eab308';
      elements.marginBadge.style.backgroundColor = 'rgba(234, 179, 8, 0.2)';
    } else if (result.netMarginPercent >= 10) {
      elements.marginBadge.textContent = 'Atenção';
      elements.marginBadge.style.color = '#ffb020';
      elements.marginBadge.style.backgroundColor = 'rgba(255, 176, 32, 0.2)';
    } else if (result.netMarginPercent > 0) {
      elements.marginBadge.textContent = 'Crítica';
      elements.marginBadge.style.color = '#ff3f5e';
      elements.marginBadge.style.backgroundColor = 'rgba(255, 63, 94, 0.2)';
    } else {
      elements.marginBadge.textContent = 'Prejuízo';
      elements.marginBadge.style.color = '#ff3f5e';
      elements.marginBadge.style.backgroundColor = 'rgba(255, 63, 94, 0.3)';
    }
  }

  // Lucro por hora de impressão
  const totalHours = result.totalHours || Math.max(0.1, (state.printHours || 0) + (state.printMinutes || 0) / 60);
  const hourlyProfit = totalHours > 0 ? (result.netProfit / totalHours) : 0;
  if (elements.detLucroHourly) {
    elements.detLucroHourly.textContent = `${engine.formatCurrency(hourlyProfit)}/hora`;
  }

  // 5. Capacidade Produtiva (20h / 30d)
  const capacity = engine.calculateProductionCapacity(result.netProfit, effectivePrice, totalHours, 20);
  if (elements.detCapDiario) {
    elements.detCapDiario.textContent = engine.formatCurrency(capacity.dailyProfit);
  }
  if (elements.detCapMensal) {
    elements.detCapMensal.textContent = engine.formatCurrency(capacity.monthlyProfit);
  }

  // 6. Detalhe do Canal Selecionado
  const mpKey = state.marketplaceKey;
  if (mpKey === 'shopee_fge' || mpKey === 'shopee_padrao') {
    const mp = MARKETPLACE_CONFIG[mpKey];
    if (elements.detChannelHeader) elements.detChannelHeader.textContent = 'DETALHE SHOPEE';
    const commRate = mp.commissionPercent;
    const rawComm = Math.min(effectivePrice * (commRate / 100), mp.commissionCap);
    const fixedFee = mp.fixedFee + (state.isCpfShopee ? mp.cpfExtraFee : 0);
    if (elements.detChannelRow1Label) elements.detChannelRow1Label.textContent = `Comissão (${commRate.toFixed(1)}%)`;
    if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = engine.formatCurrency(rawComm);
    if (elements.detChannelRow2Label) elements.detChannelRow2Label.textContent = 'Taxa fixa';
    if (elements.detChannelRow2Val) elements.detChannelRow2Val.textContent = engine.formatCurrency(fixedFee);
  } else if (mpKey === 'ml_premium' || mpKey === 'ml_classico') {
    const mp = MARKETPLACE_CONFIG[mpKey];
    if (elements.detChannelHeader) elements.detChannelHeader.textContent = 'DETALHE MERCADO LIVRE';
    const commRate = mp.commissionPercent;
    const rawComm = effectivePrice * (commRate / 100);
    if (elements.detChannelRow1Label) elements.detChannelRow1Label.textContent = `Comissão (${commRate.toFixed(1)}%)`;
    if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = engine.formatCurrency(rawComm);
    if (elements.detChannelRow2Label) {
      elements.detChannelRow2Label.textContent = result.shippingMeta
        ? `Envio ML (${result.shippingMeta.weightBandLabel})`
        : 'Envio ML (Manual)';
    }
    if (elements.detChannelRow2Val) elements.detChannelRow2Val.textContent = engine.formatCurrency(result.shippingCost);
  } else if (mpKey === 'tiktok_shop') {
    if (elements.detChannelHeader) elements.detChannelHeader.textContent = 'DETALHE TIKTOK SHOP';
    const rawComm = effectivePrice * 0.14;
    if (elements.detChannelRow1Label) elements.detChannelRow1Label.textContent = 'Comissão (14.0%)';
    if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = engine.formatCurrency(rawComm);
    if (elements.detChannelRow2Label) elements.detChannelRow2Label.textContent = 'Taxa fixa';
    if (elements.detChannelRow2Val) elements.detChannelRow2Val.textContent = engine.formatCurrency(4.00);
  } else if (mpKey === 'venda_direta') {
    if (elements.detChannelHeader) elements.detChannelHeader.textContent = 'DETALHE VENDA FÍSICA';
    if (state.paymentMethodDirect === 'card') {
      if (elements.detChannelRow1Label) elements.detChannelRow1Label.textContent = `Taxa Cartão (${state.cardFeePercentDirect}%)`;
      if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = engine.formatCurrency(result.marketplaceFee);
    } else {
      if (elements.detChannelRow1Label) elements.detChannelRow1Label.textContent = 'Taxa Pix (0%)';
      if (elements.detChannelRow1Val) elements.detChannelRow1Val.textContent = 'R$ 0,00';
    }
    if (elements.detChannelRow2Label) elements.detChannelRow2Label.textContent = 'Frete / Entrega';
    if (elements.detChannelRow2Val) elements.detChannelRow2Val.textContent = engine.formatCurrency(result.shippingCost);
  }

  // 7. Helpers de compatibilidade
  if (elements.pricingCostFabricacao) {
    elements.pricingCostFabricacao.textContent = engine.formatCurrency(prodEq.totalProductionCost);
  }
  if (elements.pricingCostTaxas) {
    elements.pricingCostTaxas.textContent = engine.formatCurrency(taxaCost + impostoCost);
  }
  if (elements.pricingLucroResumo) {
    elements.pricingLucroResumo.textContent = engine.formatCurrency(result.netProfit);
    elements.pricingLucroResumo.style.color = result.netProfit >= 0 ? '#00e5a0' : 'var(--accent-red)';
  }

  // 3. Sincroniza atalhos de Margem (%)
  if (elements.marginPills) {
    elements.marginPills.forEach(pill => {
      const mVal = parseFloat(pill.getAttribute('data-margin'));
      pill.classList.toggle('active', state.calcMode === 'margin' && Math.abs(mVal - state.targetMargin) < 0.5);
    });
  }

  // 4. Sincroniza sugestões de Preço (R$)
  if (elements.pricePills) {
    elements.pricePills.forEach(pill => {
      const pVal = parseFloat(pill.getAttribute('data-price'));
      pill.classList.toggle('active', state.calcMode === 'price' && Math.abs(pVal - state.salePrice) < 0.15);
    });
  }

  // 5. Ativação visual dos cards de recomendação
  const isGoodActive = specsActive && Math.abs(effectivePrice - smartRecs.goodPrice.price) < 0.20;
  const isIdealActive = specsActive && Math.abs(effectivePrice - smartRecs.idealPrice.price) < 0.20;

  if (elements.cardGoodPrice) elements.cardGoodPrice.classList.toggle('active', isGoodActive);
  if (elements.tagGoodActive) elements.tagGoodActive.style.display = isGoodActive ? 'inline-block' : 'none';
  if (elements.cardIdealPrice) elements.cardIdealPrice.classList.toggle('active', isIdealActive);
  if (elements.tagIdealActive) elements.tagIdealActive.style.display = isIdealActive ? 'inline-block' : 'none';

  // 6. Badge de Kit
  if (elements.batchActiveBadge) {
    if (state.quantity > 1) {
      elements.batchActiveBadge.style.display = 'inline-block';
      elements.batchActiveBadge.textContent = `Kit ${state.quantity} un`;
    } else {
      elements.batchActiveBadge.style.display = 'none';
    }
  }

  // 6b. Faixa oficial 2026 & Alerta de Degrau Mercado Livre
  if (elements.mlShippingMetaBox) {
    if (result.shippingMeta) {
      const meta = result.shippingMeta;
      elements.mlShippingMetaBox.classList.toggle('is-cubed', Boolean(meta.isCubedHigher));
      const weightOrigin = meta.isCubedHigher
        ? `Cubado ${meta.volumetricGrams}g (maior que ${meta.physicalGrams}g físico)`
        : `Físico ${meta.physicalGrams}g`;
      elements.mlShippingMetaBox.textContent = `Tabela ML 2026: ${weightOrigin} · Faixa ${meta.weightBandLabel} · ${meta.priceBandLabel} → Envio ${engine.formatCurrency(result.shippingCost)}`;
    } else if (mpKey === 'ml_premium' || mpKey === 'ml_classico') {
      elements.mlShippingMetaBox.classList.remove('is-cubed');
      elements.mlShippingMetaBox.textContent = `Envio manual ativo: ${engine.formatCurrency(result.shippingCost)} (limpe o campo abaixo para voltar à tabela oficial 2026).`;
    }
  }

  if (elements.mlStepAlert) {
    const stepAlert = engine.analyzeMercadoLivreStep(effectivePrice, kitInputs);
    if (stepAlert) {
      elements.mlStepAlert.style.display = 'flex';
      if (elements.mlStepAlertText) {
        elements.mlStepAlertText.innerHTML = `<strong>⚠️ Degrau de Frete ML:</strong> A ${engine.formatCurrency(stepAlert.currentPrice)}, o envio sobe para <strong>${engine.formatCurrency(stepAlert.currentShipping)}</strong> e o lucro cai para ${engine.formatCurrency(stepAlert.currentProfit)}. Vendendo a <strong>${engine.formatCurrency(stepAlert.betterPrice)}</strong> (${stepAlert.betterBandLabel}), o envio cai para <strong>${engine.formatCurrency(stepAlert.betterShipping)}</strong> e você ganha <strong>+${engine.formatCurrency(stepAlert.profitGain)}/un</strong> no bolso!`;
      }
      if (elements.btnApplyMlStep) {
        elements.btnApplyMlStep.setAttribute('data-apply-price', stepAlert.betterPrice.toFixed(2));
        elements.btnApplyMlStep.textContent = `Aplicar ${engine.formatCurrency(stepAlert.betterPrice)}`;
      }
    } else {
      elements.mlStepAlert.style.display = 'none';
    }
  }

  // 7. Gráfico Donut SVG de Composição de Custos (Passo 4)
  renderDonutChart(result, effectivePrice, true);

  // 8. Comparativo Multicanal Completo (Passo 5)
  renderMultiChannelMatrix(effectivePrice, true, kitInputs);

  // 9. Estratégia de Promoção com Lucro Preservado (Passo 6)
  updatePromoCalculation(effectivePrice, result, true);

  // 10. Barra Mobile Flutuante
  if (elements.mobileStickyBar) {
    const mp = MARKETPLACE_CONFIG[state.marketplaceKey];
    if (elements.mobileChannelTag) elements.mobileChannelTag.textContent = mp ? (mp.subTag || mp.tag) : 'Ativo';
    
    if (elements.mobileProfitVal) {
      elements.mobileProfitVal.textContent = engine.formatCurrency(result.netProfit);
      elements.mobileProfitVal.style.color = result.netProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)';
    }
    if (elements.mobileMarginBadge) {
      elements.mobileMarginBadge.textContent = engine.formatPercent(result.netMarginPercent);
    }
  }
}

// Renderiza a matriz comparativa de canais de venda (Passo 4)
function renderMultiChannelMatrix(currentPrice, isActive = true, activeInputs = state) {
  if (!elements.matrixBody) return;

  const channels = [
    { key: 'ml_premium', name: 'Mercado Livre Premium', icon: '🟡' },
    { key: 'ml_classico', name: 'Mercado Livre Clássico', icon: '🟡' },
    { key: 'shopee_fge', name: 'Shopee (FGE 2026)', icon: '🟠' },
    { key: 'tiktok_shop', name: 'TikTok Shop', icon: '🎵' },
    { key: 'venda_direta', name: 'Venda Física / Direta (Pix 0%)', icon: '🟢' }
  ];

  if (!isActive) {
    elements.matrixBody.innerHTML = channels.map(ch => {
      const isCurrent = state.marketplaceKey === ch.key;
      return `
        <tr style="${isCurrent ? 'background: rgba(255,255,255,0.03);' : ''}">
          <td>
            <span class="channel-name">
              <span>${ch.icon}</span> ${ch.name}
              ${isCurrent ? '<span style="color:var(--text-dim); font-size:10px; margin-left:6px;">(Ativo)</span>' : ''}
            </span>
          </td>
          <td class="mono" style="color: var(--text-dim);">R$ 0,00</td>
          <td class="mono" style="color: var(--text-dim);">− R$ 0,00</td>
          <td class="mono" style="color: var(--text-dim);">R$ 0,00</td>
          <td>
            <span style="color: var(--text-dim);" class="mono">0,0%</span>
          </td>
          <td>
            <span style="font-size: 11px; color: var(--text-dim);">Aguardando</span>
          </td>
        </tr>
      `;
    }).join('');
    return;
  }

  elements.matrixBody.innerHTML = channels.map(ch => {
    const calcCopy = { ...activeInputs, marketplaceKey: ch.key };
    const r = engine.computeCostsForPrice(currentPrice, calcCopy);
    const m = engine.getMarginClassification(r.netMarginPercent);
    const isCurrent = state.marketplaceKey === ch.key;

    return `
      <tr style="${isCurrent ? 'background: rgba(0,229,160,0.07); font-weight: bold;' : ''}">
        <td>
          <span class="channel-name">
            <span>${ch.icon}</span> ${ch.name}
            ${isCurrent ? '<span style="color:var(--accent-green); font-size:10px; margin-left:6px;">(Ativo)</span>' : ''}
          </span>
        </td>
        <td class="mono">${engine.formatCurrency(r.price)}</td>
        <td class="mono" style="color: var(--accent-red)">− ${engine.formatCurrency(r.marketplaceFee + r.shippingCost)}</td>
        <td class="mono" style="color: ${r.netProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)'}">${engine.formatCurrency(r.netProfit)}</td>
        <td>
          <span style="color: ${m.color}; font-weight: 700;" class="mono">${engine.formatPercent(r.netMarginPercent)}</span>
        </td>
        <td>
          <button class="btn-ghost" style="padding: 4px 8px; font-size: 11px;" data-select-channel="${ch.key}">
            ${isCurrent ? 'Selecionado' : 'Simular'}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  // Event listener para botão Simular da matriz
  document.querySelectorAll('[data-select-channel]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const targetChannel = e.currentTarget.getAttribute('data-select-channel');
      setMarketplace(targetChannel);
    });
  });
}

// Renderiza o gráfico Donut Chart SVG interativo (Passo 4)
function renderDonutChart(result, effectivePrice, isActive = true) {
  if (!elements.donutSvg) return;

  if (!isActive || !result || effectivePrice <= 0) {
    elements.donutSvg.innerHTML = `
      <circle cx="100" cy="100" r="66" fill="none" stroke="rgba(255, 255, 255, 0.08)" stroke-width="26" stroke-dasharray="6 6" />
    `;
    if (elements.donutCenterVal) {
      elements.donutCenterVal.textContent = 'R$ 0,00';
      elements.donutCenterVal.style.color = 'var(--text-muted)';
    }
    if (elements.donutCenterLbl) {
      elements.donutCenterLbl.textContent = 'Aguardando';
    }
    if (elements.donutLegend) {
      elements.donutLegend.innerHTML = `
        <span style="font-size: 11.5px; color: var(--text-dim); text-align: center; padding: 12px; width: 100%;">
          Preencha o peso e tempo da peça para gerar o raio-x com valores em R$ e porcentagens.
        </span>
      `;
    }
    if (elements.donutBadgeStatus) {
      elements.donutBadgeStatus.textContent = 'Aguardando';
      elements.donutBadgeStatus.style.color = 'var(--text-dim)';
    }
    return;
  }

  const rawProfit = result.netProfit;
  const isLoss = rawProfit < 0;

  if (elements.donutBadgeStatus) {
    elements.donutBadgeStatus.textContent = `${engine.formatPercent(result.netMarginPercent)} Margem`;
    elements.donutBadgeStatus.style.color = isLoss ? 'var(--accent-red)' : 'var(--accent-green)';
  }

  // Segmentos de custo reais
  const segments = [
    { id: 'profit', name: isLoss ? 'Prejuízo' : 'Lucro Líquido', val: isLoss ? Math.abs(rawProfit) : rawProfit, color: isLoss ? '#ff3f5e' : '#00e5a0' },
    { id: 'marketplace', name: 'Taxa Marketplace', val: result.marketplaceFee, color: '#f59e0b' },
    { id: 'shipping', name: 'Frete / Taxa Fixa', val: result.shippingCost, color: '#818cf8' },
    { id: 'taxes', name: 'Impostos', val: result.taxesCost, color: '#f43f5e' },
    { id: 'filament', name: 'Filamento', val: result.filamentCost, color: '#ec4899' },
    { id: 'electricity', name: 'Energia Elétrica', val: result.electricityCost, color: '#00f2fe' },
    { id: 'packaging', name: 'Embalagem & Outros', val: result.packagingCost + result.insumosCost + result.depreciationCost, color: '#c084fc' }
  ].filter(s => s.val > 0.005);

  const totalVal = segments.reduce((sum, s) => sum + s.val, 0) || 1;

  segments.forEach(s => {
    s.pct = (s.val / totalVal) * 100;
  });

  const cx = 100, cy = 100, R = 78, r = 52;
  let accumAngle = 0;

  const pathsHtml = segments.map(seg => {
    const sliceAngle = (seg.val / totalVal) * 360;
    const a0 = accumAngle;
    const a1 = accumAngle + sliceAngle;
    accumAngle += sliceAngle;

    if (sliceAngle >= 359.9) {
      return `
        <circle class="donut-slice" cx="${cx}" cy="${cy}" r="${(R + r) / 2}" 
          fill="none" stroke="${seg.color}" stroke-width="${R - r}" 
          data-seg-id="${seg.id}" data-seg-val="${seg.val}" data-seg-name="${seg.name}" data-seg-pct="${seg.pct.toFixed(1)}">
        </circle>
      `;
    }

    const rad0 = (a0 - 90) * (Math.PI / 180);
    const rad1 = (a1 - 90) * (Math.PI / 180);

    const ox1 = cx + R * Math.cos(rad0);
    const oy1 = cy + R * Math.sin(rad0);
    const ox2 = cx + R * Math.cos(rad1);
    const oy2 = cy + R * Math.sin(rad1);

    const ix1 = cx + r * Math.cos(rad0);
    const iy1 = cy + r * Math.sin(rad0);
    const ix2 = cx + r * Math.cos(rad1);
    const iy2 = cy + r * Math.sin(rad1);

    const largeArc = sliceAngle > 180 ? 1 : 0;
    const d = `M ${ox1} ${oy1} A ${R} ${R} 0 ${largeArc} 1 ${ox2} ${oy2} L ${ix2} ${iy2} A ${r} ${r} 0 ${largeArc} 0 ${ix1} ${iy1} Z`;

    return `
      <path class="donut-slice" d="${d}" fill="${seg.color}" 
        stroke="var(--bg-card-sub)" stroke-width="2"
        data-seg-id="${seg.id}" data-seg-val="${seg.val}" data-seg-name="${seg.name}" data-seg-pct="${seg.pct.toFixed(1)}">
      </path>
    `;
  }).join('');

  elements.donutSvg.innerHTML = pathsHtml;

  const resetCenter = () => {
    if (elements.donutCenterVal) {
      elements.donutCenterVal.textContent = engine.formatCurrency(isLoss ? rawProfit : result.netProfit);
      elements.donutCenterVal.style.color = isLoss ? 'var(--accent-red)' : 'var(--accent-green)';
    }
    if (elements.donutCenterLbl) {
      elements.donutCenterLbl.textContent = `${engine.formatPercent(result.netMarginPercent)} Lucro`;
    }
    document.querySelectorAll('.donut-legend-item').forEach(el => el.classList.remove('highlighted'));
  };

  resetCenter();

  // Renderiza Legenda com PREÇO (R$) e PORCENTAGEM (%)
  if (elements.donutLegend) {
    elements.donutLegend.innerHTML = segments.map(seg => `
      <div class="donut-legend-item" data-legend-id="${seg.id}" data-seg-name="${seg.name}" data-seg-val="${seg.val}" data-seg-pct="${seg.pct.toFixed(1)}">
        <div class="donut-legend-left">
          <span class="donut-legend-dot" style="background: ${seg.color}"></span>
          <span class="donut-legend-name">${seg.name}</span>
        </div>
        <div class="donut-legend-right">
          <strong class="donut-legend-val mono">${engine.formatCurrency(seg.val)}</strong>
          <span class="donut-legend-pct mono">(${seg.pct.toFixed(1)}%)</span>
        </div>
      </div>
    `).join('');
  }

  // Interatividade Hover nas fatias
  elements.donutSvg.querySelectorAll('.donut-slice').forEach(slice => {
    slice.addEventListener('mouseenter', () => {
      const name = slice.getAttribute('data-seg-name');
      const val = parseFloat(slice.getAttribute('data-seg-val'));
      const pct = slice.getAttribute('data-seg-pct');
      const id = slice.getAttribute('data-seg-id');

      if (elements.donutCenterVal) {
        elements.donutCenterVal.textContent = engine.formatCurrency(val);
        elements.donutCenterVal.style.color = slice.getAttribute('fill') || 'var(--text-main)';
      }
      if (elements.donutCenterLbl) {
        elements.donutCenterLbl.textContent = `${name} (${pct}%)`;
      }

      document.querySelectorAll('.donut-legend-item').forEach(leg => {
        if (leg.getAttribute('data-legend-id') === id) leg.classList.add('highlighted');
        else leg.classList.remove('highlighted');
      });
    });

    slice.addEventListener('mouseleave', resetCenter);
  });

  // Interatividade Hover nos itens da Legenda
  if (elements.donutLegend) {
    elements.donutLegend.querySelectorAll('.donut-legend-item').forEach(leg => {
      leg.addEventListener('mouseenter', () => {
        const id = leg.getAttribute('data-legend-id');
        const name = leg.getAttribute('data-seg-name');
        const val = parseFloat(leg.getAttribute('data-seg-val'));
        const pct = leg.getAttribute('data-seg-pct');

        const targetSlice = elements.donutSvg.querySelector(`[data-seg-id="${id}"]`);
        if (targetSlice) {
          targetSlice.style.transform = 'scale(1.06)';
          targetSlice.style.filter = 'drop-shadow(0 0 10px currentColor)';
        }

        if (elements.donutCenterVal) {
          elements.donutCenterVal.textContent = engine.formatCurrency(val);
          elements.donutCenterVal.style.color = targetSlice?.getAttribute('fill') || 'var(--text-main)';
        }
        if (elements.donutCenterLbl) {
          elements.donutCenterLbl.textContent = `${name} (${pct}%)`;
        }

        document.querySelectorAll('.donut-legend-item').forEach(l => l.classList.remove('highlighted'));
        leg.classList.add('highlighted');
      });

      leg.addEventListener('mouseleave', () => {
        const id = leg.getAttribute('data-legend-id');
        const targetSlice = elements.donutSvg.querySelector(`[data-seg-id="${id}"]`);
        if (targetSlice) {
          targetSlice.style.transform = '';
          targetSlice.style.filter = '';
        }
        resetCenter();
      });
    });
  }
}

// Atualiza o simulador de promoção com lucro preservado (Passo 6)
function updatePromoCalculation(effectivePrice, result, isActive = true) {
  if (!elements.promoAnnouncedPrice || !elements.promoCustomerPays) return;

  if (!isActive || !result || effectivePrice <= 0) {
    elements.promoAnnouncedPrice.textContent = 'R$ 0,00';
    elements.promoCustomerPays.textContent = 'R$ 0,00';
    if (elements.promoTagline) {
      elements.promoTagline.textContent = '💜 Preencha os dados da peça para calcular a estratégia de desconto.';
    }
    return;
  }

  const promo = engine.calculatePromotion(effectivePrice, state.promoDiscountPercent || 10);
  elements.promoAnnouncedPrice.textContent = engine.formatCurrency(promo.announcedPrice);
  elements.promoCustomerPays.textContent = engine.formatCurrency(promo.customerPays);

  if (elements.promoTagline) {
    elements.promoTagline.textContent = `💜 ${promo.discountPercent}% de desconto na campanha · Seu lucro de ${engine.formatCurrency(result.netProfit)} continua 100% garantido no seu bolso!`;
  }
}

// Altera o marketplace ativo
function setMarketplace(key) {
  state.marketplaceKey = key;

  // Atualiza botões das tabs
  if (elements.mpTabs) {
    elements.mpTabs.forEach(tab => {
      if (tab.getAttribute('data-mp') === key) {
        tab.classList.add('active');
      } else {
        tab.classList.remove('active');
      }
    });
  }

  // Mostra/Oculta sub-opções
  if (key === 'ml_premium' || key === 'ml_classico') {
    if (elements.mlSubOptions) elements.mlSubOptions.style.display = 'block';
    if (elements.shopeeSubOptions) elements.shopeeSubOptions.style.display = 'none';
    if (elements.diretaSubOptions) elements.diretaSubOptions.style.display = 'none';
    const radio = document.querySelector(`input[name="ml-tier"][value="${key}"]`);
    if (radio) radio.checked = true;
  } else if (key === 'shopee_fge' || key === 'shopee_padrao') {
    if (elements.mlSubOptions) elements.mlSubOptions.style.display = 'none';
    if (elements.shopeeSubOptions) elements.shopeeSubOptions.style.display = 'block';
    if (elements.diretaSubOptions) elements.diretaSubOptions.style.display = 'none';
    const radio = document.querySelector(`input[name="shopee-tier"][value="${key}"]`);
    if (radio) radio.checked = true;
    if (elements.shopeeCpfToggle) elements.shopeeCpfToggle.checked = Boolean(state.isCpfShopee);
  } else if (key === 'venda_direta') {
    if (elements.mlSubOptions) elements.mlSubOptions.style.display = 'none';
    if (elements.shopeeSubOptions) elements.shopeeSubOptions.style.display = 'none';
    if (elements.diretaSubOptions) elements.diretaSubOptions.style.display = 'block';
    if (elements.diretaCardFeeBox) {
      elements.diretaCardFeeBox.style.display = state.paymentMethodDirect === 'card' ? 'flex' : 'none';
    }
  } else {
    // tiktok_shop
    if (elements.mlSubOptions) elements.mlSubOptions.style.display = 'none';
    if (elements.shopeeSubOptions) elements.shopeeSubOptions.style.display = 'none';
    if (elements.diretaSubOptions) elements.diretaSubOptions.style.display = 'none';
  }

  updateCalculations();
}

// Estado de importação de arquivos (.gcode / .3mf) — peça única ou múltiplas partes
let uploadMode = 'single';
let attachedFiles = [];
let lastAutoProductName = '';

function escapeHtmlText(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMinutesCompact(totalMinutes) {
  const safeMin = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(safeMin / 60);
  const m = safeMin % 60;
  return `${h}h ${m}m`;
}

function setUploadMode(mode) {
  uploadMode = mode === 'multi' ? 'multi' : 'single';

  if (elements.uploadModeTabs) {
    elements.uploadModeTabs.forEach((tab) => {
      const isActive = tab.getAttribute('data-upload-mode') === uploadMode;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });
  }

  if (elements.dropzoneTitleText) {
    elements.dropzoneTitleText.textContent =
      uploadMode === 'multi'
        ? 'Anexe vários arquivos da Bambu (.gcode ou .3mf)'
        : 'Arraste seu arquivo fatiado (.gcode ou .3mf)';
  }

  if (elements.dropzoneSubText) {
    elements.dropzoneSubText.textContent =
      uploadMode === 'multi'
        ? 'Selecione vários de uma vez ou adicione parte por parte para somar peso e tempo:'
        : 'Preenche peso e tempo automaticamente do fatiador, ou digite abaixo:';
  }

  if (elements.btnBrowseGcode) {
    elements.btnBrowseGcode.textContent =
      uploadMode === 'multi' ? '+ Selecionar arquivos' : 'Selecionar';
  }

  if (elements.multiFilesPanel) {
    elements.multiFilesPanel.style.display =
      uploadMode === 'multi' && attachedFiles.length > 0 ? 'block' : 'none';
  }
}

function applyDetectedMachineAndFilament(meta) {
  if (meta.filamentType) {
    if (elements.filamentSelect) elements.filamentSelect.value = meta.filamentType;
    const prof = FILAMENT_PROFILES.find((f) => f.id === meta.filamentType);
    if (prof && elements.filamentPriceInput) {
      elements.filamentPriceInput.value = prof.defaultPrice.toFixed(2);
      state.filamentPriceKg = prof.defaultPrice;
    }
    state.filamentType = meta.filamentType;
  }

  if (meta.printerModel) {
    const lower = meta.printerModel.toLowerCase();
    let matchId = null;
    if (lower.includes('a1 mini')) matchId = 'bambu-a1-mini';
    else if (lower.includes('a1')) matchId = 'bambu-a1';
    else if (lower.includes('p1p')) matchId = 'bambu-p1p';
    else if (lower.includes('p1s')) matchId = 'bambu-p1s';
    else if (lower.includes('x1')) matchId = 'bambu-x1c';
    else if (lower.includes('k1')) matchId = 'creality-k1';
    else if (lower.includes('ender')) matchId = 'creality-ender3';
    else if (lower.includes('neptune')) matchId = 'neptune-4';
    if (matchId && elements.printerSelect) {
      elements.printerSelect.value = matchId;
      const prof = PRINTER_PROFILES.find((p) => p.id === matchId);
      if (prof) {
        state.printerId = matchId;
        state.printerWatts = prof.watts;
        if (elements.printerWattsInput) elements.printerWattsInput.value = prof.watts;
      }
    }
  }
}

function renderAttachedFilesList() {
  if (!elements.multiFilesPanel || !elements.multiFilesList) return;

  if (uploadMode !== 'multi' || attachedFiles.length === 0) {
    elements.multiFilesPanel.style.display = 'none';
    elements.multiFilesList.innerHTML = '';
    return;
  }

  elements.multiFilesPanel.style.display = 'block';

  const totalWeight = attachedFiles.reduce((acc, f) => acc + (f.weightGrams || 0), 0);
  const totalMin = attachedFiles.reduce((acc, f) => acc + (f.totalMinutes || 0), 0);

  if (elements.multiFilesCount) {
    elements.multiFilesCount.textContent =
      attachedFiles.length === 1 ? '1 arquivo' : `${attachedFiles.length} arquivos`;
  }
  if (elements.multiFilesTotals) {
    elements.multiFilesTotals.textContent = `Total: ${totalWeight.toFixed(1).replace(/\.0$/, '')}g · ${formatMinutesCompact(totalMin)}`;
  }

  elements.multiFilesList.innerHTML = attachedFiles
    .map((item) => {
      const displayName = escapeHtmlText(item.cleanName || item.fileName);
      const rawName = escapeHtmlText(item.fileName);
      const slicerLabel = escapeHtmlText(item.slicer || 'Fatiador');
      const weightLabel = `${Number(item.weightGrams || 0).toFixed(1).replace(/\.0$/, '')}g`;
      const timeLabel = formatMinutesCompact(item.totalMinutes);
      return `
        <div class="multi-file-row">
          <div class="multi-file-info">
            <div class="multi-file-name" title="${rawName}">${displayName}</div>
            <div class="multi-file-meta">${rawName} · ${slicerLabel}</div>
          </div>
          <div class="multi-file-metrics">
            <span>${weightLabel} · ${timeLabel}</span>
            <button type="button" class="multi-file-remove" data-remove-uid="${escapeHtmlText(item.uid)}" title="Remover parte">✕</button>
          </div>
        </div>
      `;
    })
    .join('');

  elements.multiFilesList.querySelectorAll('[data-remove-uid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-remove-uid');
      removeAttachedFile(uid);
    });
  });
}

function recalculateFromAttachedFiles() {
  if (attachedFiles.length === 0) {
    state.fileUploaded = false;
    state.weightGrams = 0;
    state.printHours = 0;
    state.printMinutes = 0;
    if (elements.weightInput) elements.weightInput.value = '';
    if (elements.hoursInput) elements.hoursInput.value = '';
    if (elements.minutesInput) elements.minutesInput.value = '';
    if (elements.productNameInput && elements.productNameInput.value === lastAutoProductName) {
      elements.productNameInput.value = '';
      state.productName = '';
      lastAutoProductName = '';
    }
    if (elements.dropzoneStatus) elements.dropzoneStatus.style.display = 'none';
    if (elements.dropzoneTip) elements.dropzoneTip.style.display = 'none';
    renderAttachedFilesList();
    updateCalculations();
    return;
  }

  const totalWeight = Math.round(
    attachedFiles.reduce((acc, f) => acc + (Number(f.weightGrams) || 0), 0) * 100
  ) / 100;
  const totalMinutes = Math.round(
    attachedFiles.reduce((acc, f) => acc + (Number(f.totalMinutes) || 0), 0)
  );
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;

  state.weightGrams = totalWeight;
  state.printHours = totalHours;
  state.printMinutes = remMinutes;
  state.fileUploaded = true;

  if (elements.weightInput) elements.weightInput.value = totalWeight;
  if (elements.hoursInput) elements.hoursInput.value = totalHours;
  if (elements.minutesInput) elements.minutesInput.value = remMinutes;

  const firstNamed = attachedFiles.find((f) => f.cleanName && f.cleanName !== 'Peça Impressa 3D');
  const suggestedName = firstNamed
    ? attachedFiles.length > 1
      ? `${firstNamed.cleanName} (+${attachedFiles.length - 1} ${attachedFiles.length === 2 ? 'parte' : 'partes'})`
      : firstNamed.cleanName
    : '';

  if (
    suggestedName &&
    elements.productNameInput &&
    (!elements.productNameInput.value.trim() || elements.productNameInput.value === lastAutoProductName)
  ) {
    elements.productNameInput.value = suggestedName;
    state.productName = suggestedName;
    lastAutoProductName = suggestedName;
  }

  const lastMeta = attachedFiles[attachedFiles.length - 1];
  applyDetectedMachineAndFilament(lastMeta);

  const hasModelOnly = attachedFiles.some((f) => f.isModelOnly);
  if (elements.dropzoneStatus) {
    elements.dropzoneStatus.style.display = 'flex';
    if (attachedFiles.length > 1) {
      if (elements.dropzoneStatusIcon) elements.dropzoneStatusIcon.textContent = hasModelOnly ? '💡' : '✓';
      if (elements.dropzoneStatusText) {
        elements.dropzoneStatusText.textContent = `${attachedFiles.length} arquivos somados: ${totalHours}h ${remMinutes}m · ${totalWeight.toFixed(1).replace(/\.0$/, '')}g total`;
      }
      elements.dropzoneStatus.style.borderColor = 'var(--accent-green-border)';
      elements.dropzoneStatus.style.background = 'rgba(0, 229, 160, 0.12)';
      elements.dropzoneStatus.style.color = 'var(--accent-green)';
      if (elements.dropzoneTip) {
        elements.dropzoneTip.style.display = hasModelOnly ? 'block' : 'none';
        if (hasModelOnly) {
          elements.dropzoneTip.innerHTML =
            '<strong>ℹ️ Dica Bambu Studio:</strong> Algum arquivo .3mf não estava fatiado (valores estimados). Para peso e tempo exatos, exporte como <code>.gcode.3mf</code>.';
        }
      }
    } else if (hasModelOnly) {
      if (elements.dropzoneStatusIcon) elements.dropzoneStatusIcon.textContent = '💡';
      if (elements.dropzoneStatusText) {
        elements.dropzoneStatusText.textContent = `Projeto 3D: "${lastMeta.cleanName}" (${lastMeta.dimensions || ''}) · Estimativa: ~${lastMeta.weightGrams}g · ~${lastMeta.rawTimeStr}`;
      }
      elements.dropzoneStatus.style.borderColor = 'rgba(56, 189, 248, 0.4)';
      elements.dropzoneStatus.style.background = 'rgba(56, 189, 248, 0.12)';
      elements.dropzoneStatus.style.color = 'var(--accent-blue)';
      if (elements.dropzoneTip) {
        elements.dropzoneTip.style.display = 'block';
        elements.dropzoneTip.innerHTML = `
          <strong>ℹ️ Projeto 3D (.3MF) Detectado:</strong> Contém o modelo 3D com estimativa de ~${lastMeta.weightGrams}g e ~${lastMeta.rawTimeStr}.<br>
          ⚡ Para peso e tempo 100% exatos do Bambu Studio: clique na setinha ▾ ao lado de "Imprimir" e escolha "Exportar arquivo fatiado de mesa" (.gcode.3mf).
        `;
      }
    } else {
      if (elements.dropzoneStatusIcon) elements.dropzoneStatusIcon.textContent = '✓';
      if (elements.dropzoneStatusText) {
        elements.dropzoneStatusText.textContent = `${lastMeta.slicer}: ${lastMeta.rawTimeStr || `${totalHours}h ${remMinutes}m`} · ${lastMeta.weightGrams}g ${lastMeta.filamentType ? '· ' + lastMeta.filamentType.toUpperCase() : ''}`;
      }
      elements.dropzoneStatus.style.borderColor = 'var(--accent-green-border)';
      elements.dropzoneStatus.style.background = 'rgba(0, 229, 160, 0.12)';
      elements.dropzoneStatus.style.color = 'var(--accent-green)';
      if (elements.dropzoneTip) elements.dropzoneTip.style.display = 'none';
    }
  }

  // Se estiver em modo de preço e estiver 0, sugere o Preço Ideal
  if (state.calcMode === 'price') {
    const currentPriceVal = parseFloat(elements.salePriceInput?.value) || 0;
    if (currentPriceVal === 0) {
      const smartRecs = engine.computeSmartRecommendations(state, state.quantity, state.batchPackagingType);
      if (smartRecs.idealPrice && smartRecs.idealPrice.price > 0) {
        if (elements.salePriceInput) elements.salePriceInput.value = smartRecs.idealPrice.price.toFixed(2);
        state.salePrice = smartRecs.idealPrice.price;
      }
    }
  }

  renderAttachedFilesList();
  updateCalculations();
}

function removeAttachedFile(uid) {
  attachedFiles = attachedFiles.filter((f) => f.uid !== uid);
  recalculateFromAttachedFiles();
  showToast('Arquivo removido da soma.', '🗑️');
}

function clearAttachedFiles() {
  attachedFiles = [];
  if (elements.gcodeFileInput) elements.gcodeFileInput.value = '';
  recalculateFromAttachedFiles();
}

// Manipulação de um ou múltiplos arquivos G-Code / 3MF
async function handleGCodeFiles(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;

  if (files.length > 1 && uploadMode !== 'multi') {
    setUploadMode('multi');
  }

  try {
    showToast(
      files.length > 1
        ? `Analisando ${files.length} arquivos...`
        : `Analisando "${files[0].name}"...`,
      '⏳'
    );

    const parsedItems = [];
    for (const file of files) {
      const meta = await GCodeParser.parseFile(file);
      if (meta && meta.success) {
        const totalMinutes = Number.isFinite(meta.totalMinutes)
          ? meta.totalMinutes
          : (Number(meta.hours) || 0) * 60 + (Number(meta.minutes) || 0);
        parsedItems.push({
          ...meta,
          totalMinutes,
          weightGrams: Number(meta.weightGrams) || 0,
          uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        });
      }
    }

    if (parsedItems.length === 0) {
      showToast('Tempo ou peso não detectados. O arquivo precisa conter dados do fatiador.', '⚠️');
      return;
    }

    if (uploadMode === 'multi') {
      attachedFiles = [...attachedFiles, ...parsedItems];
    } else {
      attachedFiles = [parsedItems[0]];
    }

    recalculateFromAttachedFiles();

    if (uploadMode === 'multi') {
      showToast(
        `${attachedFiles.length} arquivo(s) somado(s) no cálculo!`,
        '🧩'
      );
    } else if (parsedItems[0].isModelOnly) {
      showToast(`Projeto 3D importado! Estimativas de ~${parsedItems[0].weightGrams}g aplicadas.`, '💡');
    } else {
      showToast('Arquivo fatiado importado com sucesso!', '⚡');
    }
  } catch (err) {
    console.error('Erro ao ler arquivo fatiado:', err);
    showToast('Erro ao ler arquivo.', '❌');
  } finally {
    if (elements.gcodeFileInput) elements.gcodeFileInput.value = '';
  }
}

// Zera a ferramenta e limpa todos os dados para uma nova peça
function resetCalculation() {
  attachedFiles = [];
  lastAutoProductName = '';
  renderAttachedFilesList();
  state.fileUploaded = false;
  state.productName = '';
  state.salePrice = 0;
  state.weightGrams = 0;
  state.printHours = 0;
  state.printMinutes = 0;
  state.quantity = 1;
  state.targetMargin = 50.0;

  state.isCpfShopee = false;
  state.customShipping = null;
  state.packageLengthCm = 0;
  state.packageWidthCm = 0;
  state.packageHeightCm = 0;
  state.packageExtraGrams = 0;
  state.promoDiscountPercent = 10.0;
  state.cardFeePercentDirect = 3.5;

  if (elements.productNameInput) elements.productNameInput.value = '';
  if (elements.salePriceInput) elements.salePriceInput.value = '';
  if (elements.targetMarginInput) elements.targetMarginInput.value = '50';
  if (elements.hoursInput) elements.hoursInput.value = '';
  if (elements.minutesInput) elements.minutesInput.value = '';
  if (elements.weightInput) elements.weightInput.value = '';
  if (elements.batchQtyInput) elements.batchQtyInput.value = 1;
  if (elements.gcodeFileInput) elements.gcodeFileInput.value = '';

  if (elements.shopeeCpfToggle) elements.shopeeCpfToggle.checked = false;
  if (elements.mlCustomShippingInput) elements.mlCustomShippingInput.value = '';
  if (elements.mlPkgLength) elements.mlPkgLength.value = '';
  if (elements.mlPkgWidth) elements.mlPkgWidth.value = '';
  if (elements.mlPkgHeight) elements.mlPkgHeight.value = '';
  if (elements.mlPkgExtraGrams) elements.mlPkgExtraGrams.value = '';
  if (elements.lossPercentInput) {
    const defLoss = engine.preferences.defaultLossPercent ?? 5.0;
    state.lossMarginPercent = defLoss;
    elements.lossPercentInput.value = defLoss;
  }
  if (elements.cardFeeInput) elements.cardFeeInput.value = '3.5';
  if (elements.promoDiscountInput) elements.promoDiscountInput.value = '10';

  if (elements.dropzoneStatus) elements.dropzoneStatus.style.display = 'none';
  if (elements.dropzoneTip) elements.dropzoneTip.style.display = 'none';

  updateCalculations();
  showToast('Campos limpos! Pronta para nova peça.', '🔄');
}

// ================= HISTÓRICO PROFISSIONAL & EXPORTAÇÃO DE CUSTOS =================
function normalizeHistoryItem(raw) {
  const s = raw?.state || {};
  const qty = Math.max(1, parseInt(s.quantity, 10) || 1);
  const price = Number(raw?.salePrice ?? s.salePrice ?? 0);
  const prodEq = engine.computeProductionEquation(s, qty, s.batchPackagingType || 'single');
  const kitInputs = {
    ...s,
    weightGrams: prodEq.totalWeightGrams,
    printHours: Math.floor(prodEq.totalPrintHours),
    printMinutes: Math.round((prodEq.totalPrintHours % 1) * 60),
    packagingCost: prodEq.effectivePackagingCost,
    extraInsumosCost: prodEq.totalInsumosCost,
    lossMarginPercent: s.lossMarginPercent ?? 5.0,
  };
  const r = raw?.breakdown ? null : engine.computeCostsForPrice(price, kitInputs);
  const breakdown = raw?.breakdown || {
    quantity: qty,
    weightGrams: prodEq.totalWeightGrams,
    billableWeightGrams: r?.shippingMeta?.billableGrams ?? prodEq.totalWeightGrams,
    totalHours: r?.totalHours ?? prodEq.totalPrintHours,
    filamentType: (s.filamentType || 'pla').toUpperCase(),
    filamentPriceKg: Number(s.filamentPriceKg) || 80,
    lossMarginPercent: Number(s.lossMarginPercent ?? 5.0),
    filamentCost: r?.filamentCost ?? prodEq.totalFilamentCost,
    electricityCost: r?.electricityCost ?? prodEq.totalElectricityCost,
    packagingCost: r?.packagingCost ?? prodEq.effectivePackagingCost,
    insumosCost: r?.insumosCost ?? prodEq.totalInsumosCost,
    depreciationCost: r?.depreciationCost ?? prodEq.totalDepreciationCost,
    totalProductionCost: r?.directProductionCost ?? prodEq.totalProductionCost,
    taxPercent: Number(s.taxPercent) || 0,
    taxesCost: r?.taxesCost ?? 0,
    marketplaceFee: r?.marketplaceFee ?? 0,
    shippingCost: r?.shippingCost ?? 0,
    totalDeductions: r?.totalDeductions ?? 0,
  };

  return {
    ...raw,
    createdAtTs: Number(raw?.createdAtTs) || Number(raw?.id) || Date.now(),
    name: raw?.name || s.productName || 'Peça Impressa 3D',
    marketplaceKey: s.marketplaceKey || 'ml_premium',
    marketplaceName: raw?.marketplaceName || MARKETPLACE_CONFIG[s.marketplaceKey]?.name || 'Marketplace',
    salePrice: price,
    netProfit: Number(raw?.netProfit ?? r?.netProfit ?? 0),
    netMargin: Number(raw?.netMargin ?? r?.netMarginPercent ?? 0),
    breakdown,
  };
}

function getFilteredHistoryItems() {
  const query = (elements.historySearchInput?.value || '').trim().toLowerCase();
  const channel = elements.historyChannelFilter?.value || 'all';
  const sort = elements.historySortSelect?.value || 'newest';

  const list = savedCalculations
    .map(normalizeHistoryItem)
    .filter((item) => {
      if (channel === 'ml' && !item.marketplaceKey.startsWith('ml_')) return false;
      if (channel === 'shopee' && !item.marketplaceKey.startsWith('shopee_')) return false;
      if (channel === 'tiktok' && item.marketplaceKey !== 'tiktok_shop') return false;
      if (channel === 'direta' && item.marketplaceKey !== 'venda_direta') return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.marketplaceName.toLowerCase().includes(query) ||
        (item.breakdown.filamentType || '').toLowerCase().includes(query)
      );
    });

  if (sort === 'profit_desc') list.sort((a, b) => b.netProfit - a.netProfit);
  else if (sort === 'margin_desc') list.sort((a, b) => b.netMargin - a.netMargin);
  else if (sort === 'cost_desc') list.sort((a, b) => b.breakdown.totalProductionCost - a.breakdown.totalProductionCost);
  else if (sort === 'price_desc') list.sort((a, b) => b.salePrice - a.salePrice);
  else list.sort((a, b) => b.createdAtTs - a.createdAtTs);

  return list;
}

function saveCalculation() {
  syncStateFromInputs();
  if (!hasActiveProduct(state)) {
    showToast('Suba um arquivo ou preencha os dados da peça antes de salvar.', '⚠️');
    return;
  }

  const prodEq = engine.computeProductionEquation(state, state.quantity, state.batchPackagingType);
  const kitInputs = {
    ...state,
    weightGrams: prodEq.totalWeightGrams,
    printHours: Math.floor(prodEq.totalPrintHours),
    printMinutes: Math.round((prodEq.totalPrintHours % 1) * 60),
    packagingCost: prodEq.effectivePackagingCost,
    extraInsumosCost: prodEq.totalInsumosCost,
    lossMarginPercent: state.lossMarginPercent,
  };
  const result = engine.computeCostsForPrice(state.salePrice, kitInputs);
  const now = Date.now();

  const item = {
    id: String(now),
    createdAtTs: now,
    date: new Date(now).toLocaleDateString('pt-BR') + ' ' + new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    name: state.productName || 'Peça Impressa 3D',
    state: { ...state },
    salePrice: state.salePrice,
    netProfit: result.netProfit,
    netMargin: result.netMarginPercent,
    marketplaceKey: state.marketplaceKey,
    marketplaceName: MARKETPLACE_CONFIG[state.marketplaceKey]?.name || 'Marketplace',
    breakdown: {
      quantity: state.quantity,
      weightGrams: prodEq.totalWeightGrams,
      billableWeightGrams: result.shippingMeta?.billableGrams ?? prodEq.totalWeightGrams,
      totalHours: result.totalHours,
      filamentType: (state.filamentType || 'pla').toUpperCase(),
      filamentPriceKg: state.filamentPriceKg,
      lossMarginPercent: state.lossMarginPercent,
      filamentCost: result.filamentCost,
      electricityCost: result.electricityCost,
      packagingCost: result.packagingCost,
      insumosCost: result.insumosCost,
      depreciationCost: result.depreciationCost,
      totalProductionCost: result.directProductionCost,
      taxPercent: state.taxPercent,
      taxesCost: result.taxesCost,
      marketplaceFee: result.marketplaceFee,
      shippingCost: result.shippingCost,
      totalDeductions: result.totalDeductions,
    },
  };

  savedCalculations.unshift(item);
  try {
    localStorage.setItem(getHistoryStorageKey(), JSON.stringify(savedCalculations));
  } catch (e) {
    console.warn(e);
  }

  showToast(`Cálculo de "${item.name}" salvo com custos completos!`, '💾');
}

function renderHistory() {
  if (!elements.historyList) return;

  const items = getFilteredHistoryItems();

  // Atualiza cards de resumo
  if (elements.histStatCount) elements.histStatCount.textContent = String(items.length);
  if (items.length === 0) {
    if (elements.histStatAvgCost) elements.histStatAvgCost.textContent = 'R$ 0,00';
    if (elements.histStatAvgProfit) elements.histStatAvgProfit.textContent = 'R$ 0,00';
    if (elements.histStatAvgMargin) elements.histStatAvgMargin.textContent = '0,0%';
    elements.historyList.innerHTML = `
      <div style="text-align: center; color: var(--text-dim); padding: 36px 16px; font-size: 13px; line-height: 1.6; border: 1px dashed var(--border-subtle); border-radius: 12px;">
        ${savedCalculations.length === 0
          ? 'Nenhum cálculo salvo ainda.<br>Clique em <strong>"Salvar Peça"</strong> para guardar orçamentos com todos os custos de produção!'
          : 'Nenhuma peça corresponde aos filtros de busca atuais.'}
      </div>
    `;
    return;
  }

  const avgCost = items.reduce((acc, i) => acc + i.breakdown.totalProductionCost, 0) / items.length;
  const avgProfit = items.reduce((acc, i) => acc + i.netProfit, 0) / items.length;
  const avgMargin = items.reduce((acc, i) => acc + i.netMargin, 0) / items.length;
  if (elements.histStatAvgCost) elements.histStatAvgCost.textContent = engine.formatCurrency(avgCost);
  if (elements.histStatAvgProfit) elements.histStatAvgProfit.textContent = engine.formatCurrency(avgProfit);
  if (elements.histStatAvgMargin) elements.histStatAvgMargin.textContent = `${avgMargin.toFixed(1)}%`;

  elements.historyList.innerHTML = items.map((item) => {
    const b = item.breakdown;
    const mc = engine.getMarginClassification(item.netMargin);
    const totalMin = Math.round((Number(b.totalHours) || 0) * 60);
    const timeStr = `${Math.floor(totalMin / 60)}h ${totalMin % 60}m`;
    const qtyBadge = b.quantity > 1 ? ` · Kit ${b.quantity}x` : '';
    const lossStr = `${Number(b.lossMarginPercent ?? 5).toFixed(0)}%`;

    return `
      <article class="history-pro-card">
        <div class="history-pro-top">
          <div style="min-width:0;flex:1;">
            <div class="history-pro-title">${escapeHtmlText(item.name)}</div>
            <div class="history-pro-meta">
              ${escapeHtmlText(item.marketplaceName)}${qtyBadge} · ${escapeHtmlText(b.filamentType)} · ${Number(b.weightGrams || 0).toFixed(1).replace(/\.0$/, '')}g · ${timeStr} · ${escapeHtmlText(item.date)}
            </div>
          </div>
          <div class="history-pro-price-group">
            <div class="history-pro-metric">
              <span class="history-pro-metric-lbl">Venda</span>
              <strong class="history-pro-metric-val" style="color:#fff;">${engine.formatCurrency(item.salePrice)}</strong>
            </div>
            <div class="history-pro-metric">
              <span class="history-pro-metric-lbl">Lucro Líq.</span>
              <strong class="history-pro-metric-val" style="color:${item.netProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)'};">${engine.formatCurrency(item.netProfit)}</strong>
            </div>
            <span class="history-pro-badge" style="color:${mc.color};background:${mc.bg};">
              ${item.netMargin.toFixed(1)}% · ${mc.label}
            </span>
          </div>
        </div>

        <div class="history-pro-costs">
          <div class="history-cost-chip">
            <span>Filamento (+${lossStr} perda)</span>
            <strong>${engine.formatCurrency(b.filamentCost)}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Energia elétrica</span>
            <strong>${engine.formatCurrency(b.electricityCost)}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Embalagem</span>
            <strong>${engine.formatCurrency(b.packagingCost)}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Insumos extras</span>
            <strong>${engine.formatCurrency(b.insumosCost)}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Bico / Máquina</span>
            <strong>${engine.formatCurrency(b.depreciationCost)}</strong>
          </div>
          <div class="history-cost-chip is-total">
            <span>Custo Total Produção</span>
            <strong>${engine.formatCurrency(b.totalProductionCost)}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Taxas + Frete</span>
            <strong>${engine.formatCurrency((b.marketplaceFee || 0) + (b.shippingCost || 0))}</strong>
          </div>
          <div class="history-cost-chip">
            <span>Imposto (${Number(b.taxPercent || 0).toFixed(1)}%)</span>
            <strong>${engine.formatCurrency(b.taxesCost)}</strong>
          </div>
        </div>

        <div class="history-pro-actions">
          <button type="button" class="hist-row-btn is-load" data-load-id="${escapeHtmlText(item.id)}">📂 Carregar</button>
          <button type="button" class="hist-row-btn" data-copy-id="${escapeHtmlText(item.id)}">📋 Copiar resumo</button>
          <button type="button" class="hist-row-btn is-del" data-delete-id="${escapeHtmlText(item.id)}">🗑️ Excluir</button>
        </div>
      </article>
    `;
  }).join('');

  elements.historyList.querySelectorAll('[data-load-id]').forEach((btn) => {
    btn.addEventListener('click', () => loadCalculation(btn.getAttribute('data-load-id')));
  });
  elements.historyList.querySelectorAll('[data-copy-id]').forEach((btn) => {
    btn.addEventListener('click', () => copyHistoryItemSummary(btn.getAttribute('data-copy-id')));
  });
  elements.historyList.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', () => deleteCalculation(btn.getAttribute('data-delete-id')));
  });
}

function formatBrNumber(value, decimals = 2) {
  return Number(value || 0).toFixed(decimals).replace('.', ',');
}

function escapeCsvCell(value) {
  const s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[;"\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function exportHistoryToCsv() {
  const items = getFilteredHistoryItems();
  if (!items.length) {
    showToast('Não há itens no histórico para exportar.', '⚠️');
    return;
  }

  const headers = [
    'Data',
    'Nome da Peça',
    'Canal',
    'Qtd/Kit',
    'Material',
    'Preço Filamento (R$/kg)',
    'Peso Peça (g)',
    'Perda (%)',
    'Peso Cobrado ML (g)',
    'Tempo Impressão (h)',
    'Custo Filamento (R$)',
    'Custo Energia (R$)',
    'Custo Embalagem (R$)',
    'Custo Insumos Extras (R$)',
    'Custo Bico/Máquina (R$)',
    'Custo Total Produção (R$)',
    'Imposto (%)',
    'Custo Imposto (R$)',
    'Taxa/Comissão Canal (R$)',
    'Frete/Envio (R$)',
    'Total Deduções (R$)',
    'Preço de Venda (R$)',
    'Lucro Líquido (R$)',
    'Margem Líquida (%)',
  ];

  const rows = items.map((item) => {
    const b = item.breakdown;
    return [
      item.date,
      item.name,
      item.marketplaceName,
      b.quantity,
      b.filamentType,
      formatBrNumber(b.filamentPriceKg),
      formatBrNumber(b.weightGrams, 1),
      formatBrNumber(b.lossMarginPercent, 1),
      formatBrNumber(b.billableWeightGrams, 0),
      formatBrNumber(b.totalHours, 2),
      formatBrNumber(b.filamentCost),
      formatBrNumber(b.electricityCost),
      formatBrNumber(b.packagingCost),
      formatBrNumber(b.insumosCost),
      formatBrNumber(b.depreciationCost),
      formatBrNumber(b.totalProductionCost),
      formatBrNumber(b.taxPercent, 1),
      formatBrNumber(b.taxesCost),
      formatBrNumber(b.marketplaceFee),
      formatBrNumber(b.shippingCost),
      formatBrNumber(b.totalDeductions),
      formatBrNumber(item.salePrice),
      formatBrNumber(item.netProfit),
      formatBrNumber(item.netMargin, 1),
    ].map(escapeCsvCell).join(';');
  });

  // Linha de totais para conferência rápida no Excel
  const sum = (fn) => items.reduce((acc, i) => acc + Number(fn(i) || 0), 0);
  const totalRow = [
    'TOTAIS',
    `${items.length} peças`,
    '', '', '', '',
    formatBrNumber(sum((i) => i.breakdown.weightGrams), 1),
    '', '',
    formatBrNumber(sum((i) => i.breakdown.totalHours), 2),
    formatBrNumber(sum((i) => i.breakdown.filamentCost)),
    formatBrNumber(sum((i) => i.breakdown.electricityCost)),
    formatBrNumber(sum((i) => i.breakdown.packagingCost)),
    formatBrNumber(sum((i) => i.breakdown.insumosCost)),
    formatBrNumber(sum((i) => i.breakdown.depreciationCost)),
    formatBrNumber(sum((i) => i.breakdown.totalProductionCost)),
    '',
    formatBrNumber(sum((i) => i.breakdown.taxesCost)),
    formatBrNumber(sum((i) => i.breakdown.marketplaceFee)),
    formatBrNumber(sum((i) => i.breakdown.shippingCost)),
    formatBrNumber(sum((i) => i.breakdown.totalDeductions)),
    formatBrNumber(sum((i) => i.salePrice)),
    formatBrNumber(sum((i) => i.netProfit)),
    '',
  ].map(escapeCsvCell).join(';');

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows, totalRow].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `historico-custos-3dsj-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`Planilha exportada com ${items.length} peça(s) e custos de produção!`, '📥');
}

function printHistoryReport() {
  const items = getFilteredHistoryItems();
  if (!items.length) {
    showToast('Não há itens no histórico para imprimir.', '⚠️');
    return;
  }

  const totalProd = items.reduce((acc, i) => acc + i.breakdown.totalProductionCost, 0);
  const totalSales = items.reduce((acc, i) => acc + i.salePrice, 0);
  const totalProfit = items.reduce((acc, i) => acc + i.netProfit, 0);
  const rowsHtml = items.map((item) => {
    const b = item.breakdown;
    return `
      <tr>
        <td><strong>${escapeHtmlText(item.name)}</strong><br><small>${escapeHtmlText(item.date)} · ${escapeHtmlText(item.marketplaceName)}</small></td>
        <td>${b.quantity}x</td>
        <td>${Number(b.weightGrams || 0).toFixed(0)}g</td>
        <td>${engine.formatCurrency(b.filamentCost)}<br><small>(+${Number(b.lossMarginPercent ?? 5).toFixed(0)}%)</small></td>
        <td>${engine.formatCurrency(b.electricityCost)}</td>
        <td>${engine.formatCurrency(b.packagingCost + b.insumosCost + b.depreciationCost)}</td>
        <td><strong>${engine.formatCurrency(b.totalProductionCost)}</strong></td>
        <td>${engine.formatCurrency(b.marketplaceFee + b.shippingCost + b.taxesCost)}</td>
        <td>${engine.formatCurrency(item.salePrice)}</td>
        <td style="color:${item.netProfit >= 0 ? '#0f766e' : '#b91c1c'};font-weight:700;">${engine.formatCurrency(item.netProfit)} (${item.netMargin.toFixed(1)}%)</td>
      </tr>
    `;
  }).join('');

  const win = window.open('', '_blank', 'width=1100,height=780');
  if (!win) {
    showToast('Permita pop-ups para abrir o relatório de impressão/PDF.', '⚠️');
    return;
  }
  win.document.write(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Relatório de Custos e Precificações — 3DSJ</title>
      <style>
        body { font-family: Arial, sans-serif; color: #111827; padding: 24px; }
        h1 { margin: 0 0 4px; font-size: 20px; }
        .sub { color: #4b5563; font-size: 12px; margin-bottom: 16px; }
        .summary { display: flex; gap: 16px; margin-bottom: 18px; }
        .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 14px; flex: 1; }
        .box span { display: block; font-size: 11px; color: #6b7280; text-transform: uppercase; }
        .box strong { font-size: 16px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #f3f4f6; font-weight: 700; }
        small { color: #6b7280; font-size: 10px; }
        @media print { button { display: none; } body { padding: 0; } }
      </style>
    </head>
    <body>
      <h1>3DSJ Precificadora — Relatório de Custos de Produção</h1>
      <div class="sub">Gerado em ${new Date().toLocaleString('pt-BR')} · ${items.length} item(ns)</div>
      <div class="summary">
        <div class="box"><span>Custo Total Produção</span><strong>${engine.formatCurrency(totalProd)}</strong></div>
        <div class="box"><span>Soma Preços de Venda</span><strong>${engine.formatCurrency(totalSales)}</strong></div>
        <div class="box"><span>Lucro Líquido Total</span><strong>${engine.formatCurrency(totalProfit)}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Peça / Canal</th>
            <th>Qtd</th>
            <th>Peso</th>
            <th>Filamento</th>
            <th>Energia</th>
            <th>Emb./Ins./Bico</th>
            <th>Custo Prod.</th>
            <th>Taxas/Frete/Imp.</th>
            <th>Venda</th>
            <th>Lucro (%)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>window.onload = () => window.print();</script>
    </body>
    </html>
  `);
  win.document.close();
}

function copyHistoryItemSummary(id) {
  const raw = savedCalculations.find((x) => String(x.id) === String(id));
  if (!raw) return;
  const item = normalizeHistoryItem(raw);
  const b = item.breakdown;
  const text = [
    `📦 *${item.name}* (${item.marketplaceName})`,
    `• Peso: ${Number(b.weightGrams || 0).toFixed(1)}g (${b.filamentType}) · Perda: ${Number(b.lossMarginPercent ?? 5)}%`,
    `• Filamento: ${engine.formatCurrency(b.filamentCost)} | Energia: ${engine.formatCurrency(b.electricityCost)}`,
    `• Embalagem: ${engine.formatCurrency(b.packagingCost)} | Insumos: ${engine.formatCurrency(b.insumosCost)} | Bico/Máq.: ${engine.formatCurrency(b.depreciationCost)}`,
    `• *Custo Total Produção: ${engine.formatCurrency(b.totalProductionCost)}*`,
    `• Taxas/Frete: ${engine.formatCurrency(b.marketplaceFee + b.shippingCost)} | Imposto: ${engine.formatCurrency(b.taxesCost)}`,
    `• Preço de Venda: ${engine.formatCurrency(item.salePrice)}`,
    `• *Lucro Líquido: ${engine.formatCurrency(item.netProfit)} (${item.netMargin.toFixed(1)}%)*`,
  ].join('\n');

  navigator.clipboard?.writeText(text).then(
    () => showToast('Resumo com custos copiado!', '📋'),
    () => showToast('Não foi possível copiar automaticamente.', '⚠️')
  );
}

function clearAllHistory() {
  if (!savedCalculations.length) return;
  if (!window.confirm(`Deseja apagar todos os ${savedCalculations.length} cálculos salvos no histórico?`)) {
    return;
  }
  savedCalculations = [];
  try {
    localStorage.removeItem(getHistoryStorageKey());
  } catch (e) {
    console.warn(e);
  }
  renderHistory();
  showToast('Histórico limpo com sucesso.', '🗑️');
}

function loadCalculation(id) {
  const item = savedCalculations.find(x => String(x.id) === String(id));
  if (!item) return;

  Object.assign(state, item.state);
  if (state.lossMarginPercent === undefined || state.lossMarginPercent === null) {
    state.lossMarginPercent = engine.preferences.defaultLossPercent ?? 5.0;
  }

  if (elements.productNameInput) elements.productNameInput.value = state.productName;
  if (elements.salePriceInput) elements.salePriceInput.value = state.salePrice;
  if (elements.targetMarginInput) elements.targetMarginInput.value = state.targetMargin;
  if (elements.weightInput) elements.weightInput.value = state.weightGrams;
  if (elements.filamentSelect) elements.filamentSelect.value = state.filamentType;
  if (elements.filamentPriceInput) elements.filamentPriceInput.value = state.filamentPriceKg;
  if (elements.lossPercentInput) elements.lossPercentInput.value = state.lossMarginPercent;
  if (elements.hoursInput) elements.hoursInput.value = state.printHours;
  if (elements.minutesInput) elements.minutesInput.value = state.printMinutes;
  if (elements.printerSelect) elements.printerSelect.value = state.printerId;
  if (elements.printerWattsInput) elements.printerWattsInput.value = state.printerWatts;
  if (elements.kwhCostInput) elements.kwhCostInput.value = state.costPerKwh;
  if (elements.packagingInput) elements.packagingInput.value = state.packagingCost;
  if (elements.insumosInput) elements.insumosInput.value = state.extraInsumosCost;
  if (elements.machineCostInput) elements.machineCostInput.value = state.machineHourCost;
  if (elements.taxPercentInput) elements.taxPercentInput.value = state.taxPercent;
  if (elements.batchQtyInput) elements.batchQtyInput.value = state.quantity || 1;

  if (elements.shopeeCpfToggle) {
    elements.shopeeCpfToggle.checked = Boolean(state.isCpfShopee);
  }
  if (elements.mlCustomShippingInput) {
    elements.mlCustomShippingInput.value = state.customShipping !== null && state.customShipping !== undefined ? state.customShipping : '';
  }
  if (elements.mlPkgLength) elements.mlPkgLength.value = state.packageLengthCm || '';
  if (elements.mlPkgWidth) elements.mlPkgWidth.value = state.packageWidthCm || '';
  if (elements.mlPkgHeight) elements.mlPkgHeight.value = state.packageHeightCm || '';
  if (elements.mlPkgExtraGrams) elements.mlPkgExtraGrams.value = state.packageExtraGrams || '';
  if (elements.cardFeeInput) {
    elements.cardFeeInput.value = state.cardFeePercentDirect || 3.5;
  }
  if (elements.promoDiscountInput) {
    elements.promoDiscountInput.value = state.promoDiscountPercent || 10;
  }

  if (state.calcMode === 'price' && elements.modePriceBtn) {
    elements.modePriceBtn.click();
  } else if (elements.modeMarginBtn) {
    elements.modeMarginBtn.click();
  }

  setMarketplace(state.marketplaceKey);
  if (elements.historyModal) elements.historyModal.classList.remove('active');
  showToast(`Cálculo "${item.name}" carregado!`, '📂');
}

function deleteCalculation(id) {
  savedCalculations = savedCalculations.filter(x => x.id !== id);
  try {
    localStorage.setItem(getHistoryStorageKey(), JSON.stringify(savedCalculations));
  } catch (e) {
    console.warn(e);
  }
  renderHistory();
  showToast('Item removido do histórico', '🗑️');
}

// Copiar resumo formatado para o WhatsApp
function copySummaryToClipboard() {
  syncStateFromInputs();
  if (!hasActiveProduct(state)) {
    showToast('Suba um arquivo ou preencha os dados da peça antes de copiar o resumo.', '⚠️');
    return;
  }
  const r = engine.computeCostsForPrice(state.salePrice, state);
  const mp = MARKETPLACE_CONFIG[state.marketplaceKey] || { name: 'Marketplace' };

  let kitSection = '';
  if (state.quantity > 1) {
    kitSection = `
━━━━━━━━━━━━━━━━━━━━
📦 *KIT COM ${state.quantity} UNIDADES*
💰 Preço Total do Kit: ${engine.formatCurrency(state.salePrice)}
✅ Lucro Total do Kit: ${engine.formatCurrency(r.netProfit)} (${r.netMarginPercent.toFixed(1)}%)
🎯 Lucro por Unidade: ${engine.formatCurrency(r.netProfit / state.quantity)}`;
  }

  const summary = `
📊 *PRECIFICAÇÃO 3D - Plataforma3D*
📦 *Produto:* ${state.productName || 'Peça Impressa 3D'}
🏢 *Canal:* ${mp.name}
━━━━━━━━━━━━━━━━━━━━
🏷️ *Preço de Venda:* ${engine.formatCurrency(state.salePrice)}
└─ Taxa do Canal: − ${engine.formatCurrency(r.marketplaceFee)}
${r.shippingCost > 0 ? `└─ Frete / Custo Fixo: − ${engine.formatCurrency(r.shippingCost)}\n` : ''}└─ Impostos (${state.taxPercent}%): − ${engine.formatCurrency(r.taxesCost)}
└─ Filamento (${state.weightGrams}g): − ${engine.formatCurrency(r.filamentCost)}
└─ Energia (${state.printHours}h${state.printMinutes}m): − ${engine.formatCurrency(r.electricityCost)}
└─ Embalagem & Manutenção: − ${engine.formatCurrency(r.packagingCost + r.insumosCost + r.depreciationCost)}
━━━━━━━━━━━━━━━━━━━━
✅ *LUCRO LÍQUIDO NO BOLSO:* ${engine.formatCurrency(r.netProfit)} (${r.netMarginPercent.toFixed(1)}% de margem real)${kitSection}
`.trim();

  navigator.clipboard.writeText(summary).then(() => {
    showToast('Resumo copiado para o WhatsApp!', '📋');
  }).catch(() => {
    showToast('Não foi possível copiar automaticamente.', '⚠️');
  });
}

// Configura todos os Event Listeners da página
function setupEventListeners() {
  // Tabs dos marketplaces
  if (elements.mpTabs) {
    elements.mpTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const key = tab.getAttribute('data-mp');
        setMarketplace(key);
      });
    });
  }

  // Radio sub-options do ML
  document.querySelectorAll('input[name="ml-tier"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      setMarketplace(e.target.value);
    });
  });

  // Radio sub-options da Shopee
  document.querySelectorAll('input[name="shopee-tier"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      setMarketplace(e.target.value);
    });
  });

  // Radio da Venda Direta
  document.querySelectorAll('input[name="direta-tier"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      state.paymentMethodDirect = e.target.value;
      if (elements.diretaCardFeeBox) {
        elements.diretaCardFeeBox.style.display = e.target.value === 'card' ? 'flex' : 'none';
      }
      updateCalculations();
    });
  });

  // Checkbox Shopee CPF
  if (elements.shopeeCpfToggle) {
    elements.shopeeCpfToggle.addEventListener('change', (e) => {
      state.isCpfShopee = e.target.checked;
      updateCalculations();
      if (state.isCpfShopee) {
        showToast('Taxa de CPF da Shopee (+R$ 5,00/item) aplicada.', '🟠');
      } else {
        showToast('Taxa de CPF desmarcada (vendedor CNPJ).', '✓');
      }
    });
  }

  // Frete manual ML
  if (elements.mlCustomShippingInput) {
    elements.mlCustomShippingInput.addEventListener('input', () => {
      const v = elements.mlCustomShippingInput.value.trim();
      state.customShipping = v !== '' ? parseFloat(v) : null;
      updateCalculations();
    });
  }

  // Taxa de maquininha cartão
  if (elements.cardFeeInput) {
    elements.cardFeeInput.addEventListener('input', () => {
      state.cardFeePercentDirect = parseFloat(elements.cardFeeInput.value) || 0;
      updateCalculations();
    });
  }

  // Desconto da promoção
  if (elements.promoDiscountInput) {
    elements.promoDiscountInput.addEventListener('input', () => {
      state.promoDiscountPercent = parseFloat(elements.promoDiscountInput.value) || 0;
      updateCalculations();
    });
  }

  // Pills de desconto da promoção
  if (elements.promoPills) {
    elements.promoPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        const disc = parseFloat(e.currentTarget.getAttribute('data-discount'));
        if (elements.promoDiscountInput) elements.promoDiscountInput.value = disc;
        state.promoDiscountPercent = disc;
        elements.promoPills.forEach(p => p.classList.remove('active'));
        e.currentTarget.classList.add('active');
        updateCalculations();
      });
    });
  }

  // Troca de modo Preço vs Margem
  if (elements.modeMarginBtn && elements.modePriceBtn) {
    elements.modeMarginBtn.addEventListener('click', () => {
      state.calcMode = 'margin';
      elements.modeMarginBtn.classList.add('active');
      elements.modePriceBtn.classList.remove('active');
      if (elements.priceInputGroup) elements.priceInputGroup.style.display = 'none';
      if (elements.marginInputGroup) elements.marginInputGroup.style.display = 'block';
      updateCalculations();
    });

    elements.modePriceBtn.addEventListener('click', () => {
      state.calcMode = 'price';
      elements.modePriceBtn.classList.add('active');
      elements.modeMarginBtn.classList.remove('active');
      if (elements.priceInputGroup) elements.priceInputGroup.style.display = 'block';
      if (elements.marginInputGroup) elements.marginInputGroup.style.display = 'none';
      updateCalculations();
    });
  }

  // Atalhos de Margem (30%, 40%, 50%, 60%)
  if (elements.marginPills) {
    elements.marginPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        const val = parseFloat(e.currentTarget.getAttribute('data-margin'));
        if (elements.targetMarginInput) elements.targetMarginInput.value = val;
        state.targetMargin = val;
        if (state.calcMode !== 'margin' && elements.modeMarginBtn) {
          elements.modeMarginBtn.click();
        } else {
          updateCalculations();
        }
      });
    });
  }

  // Atalhos de Preço de Venda (R$ 24,90, etc.)
  if (elements.pricePills) {
    elements.pricePills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        const val = parseFloat(e.currentTarget.getAttribute('data-price'));
        if (elements.salePriceInput) elements.salePriceInput.value = val.toFixed(2);
        state.salePrice = val;
        if (state.calcMode !== 'price' && elements.modePriceBtn) {
          elements.modePriceBtn.click();
        } else {
          updateCalculations();
        }
      });
    });
  }

  // Botões de 1 clique para Bom Preço e Preço Ideal
  if (elements.btnUseGoodPrice) {
    elements.btnUseGoodPrice.addEventListener('click', (e) => {
      e.stopPropagation();
      const currentRecs = engine.computeSmartRecommendations(state, state.quantity, state.batchPackagingType);
      if (currentRecs.goodPrice && currentRecs.goodPrice.price > 0) {
        state.salePrice = currentRecs.goodPrice.price;
        if (elements.salePriceInput) elements.salePriceInput.value = currentRecs.goodPrice.price.toFixed(2);
        if (state.calcMode === 'margin' && elements.modePriceBtn) {
          elements.modePriceBtn.click();
        } else {
          updateCalculations();
        }
        showToast(`Bom Preço aplicado: R$ ${currentRecs.goodPrice.price.toFixed(2).replace('.', ',')}`, '🟢');
      }
    });
  }

  if (elements.cardGoodPrice) {
    elements.cardGoodPrice.addEventListener('click', (e) => {
      if (e.target !== elements.btnUseGoodPrice) {
        elements.btnUseGoodPrice?.click();
      }
    });
  }

  if (elements.btnUseIdealPrice) {
    elements.btnUseIdealPrice.addEventListener('click', (e) => {
      e.stopPropagation();
      const currentRecs = engine.computeSmartRecommendations(state, state.quantity, state.batchPackagingType);
      if (currentRecs.idealPrice && currentRecs.idealPrice.price > 0) {
        state.salePrice = currentRecs.idealPrice.price;
        if (elements.salePriceInput) elements.salePriceInput.value = currentRecs.idealPrice.price.toFixed(2);
        if (state.calcMode === 'margin' && elements.modePriceBtn) {
          elements.modePriceBtn.click();
        } else {
          updateCalculations();
        }
        showToast(`Preço Ideal aplicado: R$ ${currentRecs.idealPrice.price.toFixed(2).replace('.', ',')}`, '🌟');
      }
    });
  }

  if (elements.cardIdealPrice) {
    elements.cardIdealPrice.addEventListener('click', (e) => {
      if (e.target !== elements.btnUseIdealPrice) {
        elements.btnUseIdealPrice?.click();
      }
    });
  }

  // Quick pills do Modo Kit / Lote
  if (elements.batchPills) {
    elements.batchPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        const qty = parseInt(e.currentTarget.getAttribute('data-qty'), 10);
        if (elements.batchQtyInput) elements.batchQtyInput.value = qty;
        state.quantity = qty;
        elements.batchPills.forEach(p => p.classList.remove('active'));
        e.currentTarget.classList.add('active');

        // Se estávamos com Bom Preço ou Preço Ideal ativo, recalcula o preço para o kit
        if (hasActiveSpecs(state) && state.calcMode === 'price') {
          const newRecs = engine.computeSmartRecommendations(state, qty, state.batchPackagingType);
          if (elements.cardGoodPrice && elements.cardGoodPrice.classList.contains('active')) {
            state.salePrice = newRecs.goodPrice.price;
            if (elements.salePriceInput) elements.salePriceInput.value = newRecs.goodPrice.price.toFixed(2);
          } else if (elements.cardIdealPrice && (elements.cardIdealPrice.classList.contains('active') || state.salePrice <= 0)) {
            state.salePrice = newRecs.idealPrice.price;
            if (elements.salePriceInput) elements.salePriceInput.value = newRecs.idealPrice.price.toFixed(2);
          }
        }

        updateCalculations();
      });
    });
  }

  // Troca de perfil de impressora
  if (elements.printerSelect) {
    elements.printerSelect.addEventListener('change', (e) => {
      const selected = PRINTER_PROFILES.find(p => p.id === e.target.value);
      state.printerId = e.target.value;
      if (selected) {
        state.printerWatts = selected.watts;
        if (elements.printerWattsInput) elements.printerWattsInput.value = selected.watts;
        if (elements.wattsRow) elements.wattsRow.style.display = selected.id === 'custom' ? 'block' : 'none';
      }
      updateCalculations();
    });
  }

  // Troca de tipo de filamento
  if (elements.filamentSelect) {
    elements.filamentSelect.addEventListener('change', (e) => {
      const selected = FILAMENT_PROFILES.find(f => f.id === e.target.value);
      state.filamentType = e.target.value;
      if (selected && elements.filamentPriceInput) {
        elements.filamentPriceInput.value = selected.defaultPrice.toFixed(2);
        state.filamentPriceKg = selected.defaultPrice;
      }
      updateCalculations();
    });
  }

  // Collapsible cards toggle (Ajustes de Oficina)
  document.querySelectorAll('.collapsible-trigger').forEach(trigger => {
    trigger.addEventListener('click', () => {
      trigger.classList.toggle('open');
      const content = trigger.nextElementSibling;
      if (content) content.classList.toggle('open');
    });
  });

  // Abas de modo de anexo (Peça única vs Juntar vários arquivos)
  if (elements.uploadModeTabs) {
    elements.uploadModeTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const nextMode = tab.getAttribute('data-upload-mode');
        setUploadMode(nextMode);
        if (nextMode === 'single' && attachedFiles.length > 1) {
          attachedFiles = [attachedFiles[attachedFiles.length - 1]];
          recalculateFromAttachedFiles();
        } else {
          renderAttachedFilesList();
        }
      });
    });
  }

  if (elements.btnAddMoreFiles && elements.gcodeFileInput) {
    elements.btnAddMoreFiles.addEventListener('click', () => {
      setUploadMode('multi');
      elements.gcodeFileInput.click();
    });
  }

  if (elements.btnClearFiles) {
    elements.btnClearFiles.addEventListener('click', () => {
      clearAttachedFiles();
      showToast('Lista de arquivos limpa.', '🗑️');
    });
  }

  // G-Code & 3MF Drag & Drop
  if (elements.gcodeDropzone && elements.gcodeFileInput) {
    const dropzone = elements.gcodeDropzone;
    const fileInput = elements.gcodeFileInput;

    dropzone.addEventListener('click', (e) => {
      if (e.target !== fileInput && e.target !== elements.btnBrowseGcode) {
        fileInput.click();
      }
    });

    if (elements.btnBrowseGcode) {
      elements.btnBrowseGcode.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
    }

    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', async (e) => {
      const dt = e.dataTransfer;
      const files = dt?.files;
      if (files && files.length > 0) {
        await handleGCodeFiles(files);
      }
    });

    fileInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files.length > 0) {
        await handleGCodeFiles(e.target.files);
      }
    });
  }

  // Mobile Sticky Bar listeners
  if (elements.mobileBtnDetails) {
    elements.mobileBtnDetails.addEventListener('click', () => {
      const target = document.getElementById('card-donut-breakdown') || elements.pricingHeroResult;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (elements.mobileBtnSave) {
    elements.mobileBtnSave.addEventListener('click', saveCalculation);
  }

  // Input listeners para atualização em tempo real
  const liveInputs = [
    elements.productNameInput,
    elements.salePriceInput,
    elements.targetMarginInput,
    elements.weightInput,
    elements.filamentPriceInput,
    elements.hoursInput,
    elements.minutesInput,
    elements.printerWattsInput,
    elements.kwhCostInput,
    elements.packagingInput,
    elements.insumosInput,
    elements.machineCostInput,
    elements.taxPercentInput,
    elements.lossPercentInput,
    elements.batchQtyInput,
    elements.cardFeeInput,
    elements.mlCustomShippingInput,
    elements.mlPkgLength,
    elements.mlPkgWidth,
    elements.mlPkgHeight,
    elements.mlPkgExtraGrams,
    elements.promoDiscountInput
  ].filter(Boolean);

  if (elements.btnApplyMlStep) {
    elements.btnApplyMlStep.addEventListener('click', () => {
      const nextPrice = parseFloat(elements.btnApplyMlStep.getAttribute('data-apply-price'));
      if (!nextPrice || nextPrice <= 0) return;
      if (elements.modePriceBtn) elements.modePriceBtn.click();
      if (elements.salePriceInput) elements.salePriceInput.value = nextPrice.toFixed(2);
      state.salePrice = nextPrice;
      updateCalculations();
      showToast(`Preço ajustado para ${engine.formatCurrency(nextPrice)} para maximizar o lucro no ML!`, '💡');
    });
  }

  liveInputs.forEach(input => {
    input.addEventListener('input', () => updateCalculations());
    input.addEventListener('change', () => updateCalculations());
  });

  // Botões de Limpar / Zerar
  if (elements.resetCalcBtn) {
    elements.resetCalcBtn.addEventListener('click', resetCalculation);
  }
  if (elements.quickResetBtn) {
    elements.quickResetBtn.addEventListener('click', resetCalculation);
  }

  // Modais de Histórico & Preferências & Salvar Cálculo
  if (elements.saveCalcBtn) elements.saveCalcBtn.addEventListener('click', saveCalculation);
  if (elements.btnSaveDetalhamento) elements.btnSaveDetalhamento.addEventListener('click', saveCalculation);
  if (elements.copySummaryBtn) elements.copySummaryBtn.addEventListener('click', copySummaryToClipboard);

  if (elements.historyBtn && elements.historyModal) {
    elements.historyBtn.addEventListener('click', () => {
      renderHistory();
      elements.historyModal.classList.add('active');
    });
  }

  if (elements.closeHistoryBtn && elements.historyModal) {
    elements.closeHistoryBtn.addEventListener('click', () => {
      elements.historyModal.classList.remove('active');
    });
  }

  if (elements.historySearchInput) {
    elements.historySearchInput.addEventListener('input', renderHistory);
  }
  if (elements.historyChannelFilter) {
    elements.historyChannelFilter.addEventListener('change', renderHistory);
  }
  if (elements.historySortSelect) {
    elements.historySortSelect.addEventListener('change', renderHistory);
  }
  if (elements.btnExportHistoryCsv) {
    elements.btnExportHistoryCsv.addEventListener('click', exportHistoryToCsv);
  }
  if (elements.btnPrintHistoryPdf) {
    elements.btnPrintHistoryPdf.addEventListener('click', printHistoryReport);
  }
  if (elements.btnClearAllHistory) {
    elements.btnClearAllHistory.addEventListener('click', clearAllHistory);
  }

  if (elements.prefsBtn && elements.prefsModal) {
    elements.prefsBtn.addEventListener('click', () => {
      elements.prefsModal.classList.add('active');
    });
  }

  if (elements.closePrefsBtn && elements.prefsModal) {
    elements.closePrefsBtn.addEventListener('click', () => {
      elements.prefsModal.classList.remove('active');
    });
  }

  if (elements.savePrefsBtn && elements.prefsModal) {
    elements.savePrefsBtn.addEventListener('click', () => {
      const newPrefs = {
        defaultPrinterId: elements.prefPrinterSelect ? elements.prefPrinterSelect.value : 'bambu-p1s',
        defaultKwhCost: parseFloat(elements.prefKwhInput?.value) || 0.85,
        defaultTaxPercent: parseFloat(elements.prefTaxInput?.value) || 6.0,
        defaultPackagingCost: parseFloat(elements.prefPackagingInput?.value) || 1.50,
        defaultLossPercent:
          elements.prefLossInput && elements.prefLossInput.value.trim() !== ''
            ? Math.max(0, parseFloat(elements.prefLossInput.value) || 0)
            : 5.0,
      };
      engine.savePreferences(newPrefs);
      elements.prefsModal.classList.remove('active');
      showToast('Preferências salvas!', '⚙️');
      initializeSelectors();
      updateCalculations();
    });
  }

  // Fechar modais ao clicar fora
  window.addEventListener('click', (e) => {
    if (e.target === elements.historyModal) elements.historyModal.classList.remove('active');
    if (e.target === elements.prefsModal) elements.prefsModal.classList.remove('active');
  });
}

// Inicialização da Aplicação
window.addEventListener('DOMContentLoaded', () => {
  initializeSelectors();
  setupEventListeners();
  updateCalculations();
});
