import {
  bindPasswordToggle,
  initAccessibleForm,
  postJson,
  showToast,
} from '/shared/ui.js';

const tabPassword = document.getElementById('tab-password');
const tabCode = document.getElementById('tab-code');
const panelPassword = document.getElementById('panel-password');
const panelCode = document.getElementById('panel-code');
const jumpCodeBtn = document.getElementById('btn-jump-code');
const loginSubtitle = document.getElementById('login-subtitle');

const passwordForm = document.getElementById('password-form');
const loginEmail = document.getElementById('login-email');
const loginPassword = document.getElementById('login-password');
const passwordBtn = document.getElementById('btn-password-login');
const passwordFeedback = document.getElementById('password-feedback');

const verifyCodeForm = document.getElementById('verify-code-form');
const inviteEmailInput = document.getElementById('invite-email');
const inviteCodeInput = document.getElementById('invite-code');
const verifyCodeBtn = document.getElementById('btn-verify-code');
const verifyCodeFeedback = document.getElementById('verify-code-feedback');

const completeInviteForm = document.getElementById('complete-invite-form');
const verifiedInviteEmail = document.getElementById('verified-invite-email');
const completeNameInput = document.getElementById('complete-name');
const completePasswordInput = document.getElementById('complete-password');
const completePasswordConfirmInput = document.getElementById('complete-password-confirm');
const completeInviteBtn = document.getElementById('btn-complete-invite');
const changeInviteCodeBtn = document.getElementById('btn-change-invite-code');
const completeInviteFeedback = document.getElementById('complete-invite-feedback');

let verifiedInvite = null;

function setFeedback(box, message, type) {
  if (!box) return;
  box.hidden = !message;
  box.className = `alert-box ${
    type === 'success'
      ? 'alert-success'
      : type === 'info'
        ? 'alert-info'
        : 'alert-error'
  }`;
  box.textContent = message || '';
}

function activateTab(mode) {
  const isCode = mode === 'code';
  tabPassword.setAttribute('aria-selected', String(!isCode));
  tabCode.setAttribute('aria-selected', String(isCode));
  tabPassword.tabIndex = isCode ? -1 : 0;
  tabCode.tabIndex = isCode ? 0 : -1;

  panelPassword.hidden = isCode;
  panelCode.hidden = !isCode;

  if (loginSubtitle) {
    loginSubtitle.textContent = isCode
      ? 'Use seu e-mail e o código do administrador para criar sua senha'
      : 'Acesse sua conta com e-mail e senha';
  }

  if (isCode && loginEmail.value && !inviteEmailInput.value) {
    inviteEmailInput.value = loginEmail.value;
  } else if (!isCode && inviteEmailInput.value && !loginEmail.value) {
    loginEmail.value = inviteEmailInput.value;
  }
}

tabPassword.addEventListener('click', () => activateTab('password'));
tabCode.addEventListener('click', () => activateTab('code'));
if (jumpCodeBtn) {
  jumpCodeBtn.addEventListener('click', () => {
    activateTab('code');
    if (!inviteEmailInput.value) inviteEmailInput.focus();
    else inviteCodeInput.focus();
  });
}

[tabPassword, tabCode].forEach((tab) => {
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = e.currentTarget === tabPassword ? 'code' : 'password';
      activateTab(next);
      (next === 'code' ? tabCode : tabPassword).focus();
    }
  });
});

// Auto-uppercase no código de convite
if (inviteCodeInput) {
  inviteCodeInput.addEventListener('input', () => {
    inviteCodeInput.value = inviteCodeInput.value.toUpperCase().replace(/\s+/g, '');
  });
}

// Toggle de senha
bindPasswordToggle(document.getElementById('toggle-login-password'), loginPassword);
bindPasswordToggle(document.getElementById('toggle-complete-password'), completePasswordInput);

// Validação acessível
const passwordValidator = initAccessibleForm(passwordForm);
const verifyValidator = initAccessibleForm(verifyCodeForm, {
  code(val) {
    if (!val.trim()) return 'Informe o código de acesso.';
    if (val.trim().length < 4) return 'Código muito curto.';
    return '';
  },
});
const completeValidator = initAccessibleForm(completeInviteForm, {
  password(val) {
    if (!val) return 'Crie uma senha.';
    if (val.length < 6) return 'Use pelo menos 6 caracteres.';
    return '';
  },
  confirmPassword(val) {
    if (!val) return 'Confirme sua senha.';
    if (val !== completePasswordInput.value) return 'As senhas não coincidem.';
    return '';
  },
});

// Login com Email e Senha
passwordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setFeedback(passwordFeedback, '', 'error');
  if (!passwordValidator.validate()) return;

  const originalText = passwordBtn.textContent;
  passwordBtn.disabled = true;
  passwordBtn.textContent = 'Entrando...';

  try {
    const { ok, data } = await postJson('/api/auth/login', {
      email: loginEmail.value.trim(),
      password: loginPassword.value,
    });

    if (!ok) {
      const msg = data.error || 'Não foi possível entrar.';
      setFeedback(passwordFeedback, msg, 'error');
      showToast(msg, 'error');
      return;
    }

    showToast('Login realizado! Abrindo calculadora...');
    window.location.assign(data.redirectTo || '/');
  } catch {
    setFeedback(
      passwordFeedback,
      'Erro de conexão ao entrar. Tente novamente.',
      'error'
    );
  } finally {
    passwordBtn.disabled = false;
    passwordBtn.textContent = originalText;
  }
});

// Passo 1: Validar código de convite
verifyCodeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setFeedback(verifyCodeFeedback, '', 'error');
  if (!verifyValidator.validate()) return;

  const email = inviteEmailInput.value.trim().toLowerCase();
  const code = inviteCodeInput.value.trim().toUpperCase();

  const originalText = verifyCodeBtn.textContent;
  verifyCodeBtn.disabled = true;
  verifyCodeBtn.textContent = 'Validando código...';

  try {
    const { ok, data } = await postJson('/api/auth/invite/verify', { email, code });
    if (!ok || !data?.valid) {
      const msg = data.error || 'Código inválido ou expirado.';
      setFeedback(verifyCodeFeedback, msg, 'error');
      showToast(msg, 'error');
      return;
    }

    verifiedInvite = { email: data.email || email, code };
    verifiedInviteEmail.textContent = `E-mail: ${verifiedInvite.email} · Código: ${code}`;
    completeNameInput.value = data.nome || '';
    completePasswordInput.value = '';
    completePasswordConfirmInput.value = '';
    completeValidator.resetValidation();
    setFeedback(completeInviteFeedback, '', 'info');

    verifyCodeForm.hidden = true;
    completeInviteForm.hidden = false;
    completePasswordInput.focus();
    showToast('Código validado! Crie sua senha para entrar.');
  } catch {
    setFeedback(verifyCodeFeedback, 'Erro de conexão ao validar código.', 'error');
  } finally {
    verifyCodeBtn.disabled = false;
    verifyCodeBtn.textContent = originalText;
  }
});

changeInviteCodeBtn.addEventListener('click', () => {
  verifiedInvite = null;
  completeInviteForm.hidden = true;
  verifyCodeForm.hidden = false;
  inviteCodeInput.focus();
});

// Passo 2: Criar senha e entrar direto
completeInviteForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setFeedback(completeInviteFeedback, '', 'error');
  if (!verifiedInvite) {
    changeInviteCodeBtn.click();
    return;
  }
  if (!completeValidator.validate()) return;

  const originalText = completeInviteBtn.textContent;
  completeInviteBtn.disabled = true;
  completeInviteBtn.textContent = 'Criando senha...';

  try {
    const { ok, data } = await postJson('/api/auth/invite/complete', {
      email: verifiedInvite.email,
      code: verifiedInvite.code,
      nome: completeNameInput.value.trim(),
      password: completePasswordInput.value,
      confirmPassword: completePasswordConfirmInput.value,
    });

    if (!ok) {
      const msg = data.error || 'Não foi possível criar sua senha.';
      setFeedback(completeInviteFeedback, msg, 'error');
      showToast(msg, 'error');
      return;
    }

    if (data.redirectTo === '/') {
      showToast('Senha criada! Abrindo calculadora...');
      window.location.assign('/');
      return;
    }

    setFeedback(
      completeInviteFeedback,
      data.message || 'Senha criada com sucesso! Entre com seu e-mail e senha.',
      'success'
    );
    showToast('Senha criada com sucesso!');
    loginEmail.value = verifiedInvite.email;
    setTimeout(() => activateTab('password'), 1200);
  } catch {
    setFeedback(completeInviteFeedback, 'Erro de conexão ao criar senha.', 'error');
  } finally {
    completeInviteBtn.disabled = false;
    completeInviteBtn.textContent = originalText;
  }
});

// Suporte a link direto enviado pelo admin: /auth/login?mode=code&email=...&code=...
const params = new URLSearchParams(window.location.search);
if (params.get('email')) {
  const emailVal = params.get('email').trim();
  inviteEmailInput.value = emailVal;
  loginEmail.value = emailVal;
}
if (params.get('code')) {
  inviteCodeInput.value = params.get('code').trim().toUpperCase();
}
if (params.get('mode') === 'code' || params.get('code')) {
  activateTab('code');
} else if (params.get('error') === 'link_expirado') {
  setFeedback(
    passwordFeedback,
    'Este link expirou. Entre com seu e-mail e senha ou solicite um código ao administrador.',
    'error'
  );
}

// Animação discreta de impressão 3D camada por camada (40 camadas, Z 0.20mm -> 8.00mm)
function initPrinterAnimation() {
  const layersGroup = document.getElementById('printer-layers-group');
  const nozzleGroup = document.getElementById('printer-nozzle-group');
  const layerLabel = document.getElementById('printer-layer-label');
  const progressFill = document.getElementById('printer-progress-fill');
  if (!layersGroup || !nozzleGroup || !layerLabel || !progressFill) return;

  const TOTAL_LAYERS = 40;
  const BASE_Y = 314;
  const LAYER_H = 5.4;
  const CX = 260;

  const layerData = [];
  for (let i = 0; i < TOTAL_LAYERS; i++) {
    const t = i / (TOTAL_LAYERS - 1);
    const y = BASE_Y - i * LAYER_H;
    const dy = (t - 0.5) * 2;
    const outerRadius = 96 * Math.sqrt(Math.max(0.18, 1 - dy * dy * 0.86));
    const innerRadius = Math.abs(dy) < 0.56 ? 48 * Math.sqrt(Math.max(0, 1 - (dy / 0.56) ** 2)) : 0;
    layerData.push({ y, outerRadius, innerRadius });
  }

  function renderFrame(activeCount) {
    const clamped = Math.max(1, Math.min(TOTAL_LAYERS, activeCount));
    let svgContent = '';

    for (let i = 0; i < clamped; i++) {
      const { y, outerRadius, innerRadius } = layerData[i];
      const isTop = i === clamped - 1;
      const fill = isTop ? 'url(#activeLayerGrad)' : 'url(#layerShade)';
      const opacity = isTop ? 1 : 0.72 + (i / TOTAL_LAYERS) * 0.2;

      if (innerRadius > 4) {
        const leftW = outerRadius - innerRadius;
        svgContent += `
          <rect x="${(CX - outerRadius).toFixed(1)}" y="${y.toFixed(1)}" width="${leftW.toFixed(1)}" height="4.4" rx="1.6" fill="${fill}" opacity="${opacity.toFixed(2)}"/>
          <rect x="${(CX + innerRadius).toFixed(1)}" y="${y.toFixed(1)}" width="${leftW.toFixed(1)}" height="4.4" rx="1.6" fill="${fill}" opacity="${opacity.toFixed(2)}"/>
        `;
      } else {
        svgContent += `
          <rect x="${(CX - outerRadius).toFixed(1)}" y="${y.toFixed(1)}" width="${(outerRadius * 2).toFixed(1)}" height="4.4" rx="1.6" fill="${fill}" opacity="${opacity.toFixed(2)}"/>
        `;
      }
    }

    layersGroup.innerHTML = svgContent;
    const topLayer = layerData[clamped - 1];
    const sweep = Math.sin(clamped * 0.85) * (topLayer.outerRadius * 0.55);
    nozzleGroup.setAttribute(
      'transform',
      `translate(${(CX + sweep).toFixed(1)}, ${(topLayer.y - 12).toFixed(1)})`
    );

    const zMm = (clamped * 0.2).toFixed(2);
    layerLabel.textContent = `CAMADA ${String(clamped).padStart(2, '0')}/${TOTAL_LAYERS} · Z ${zMm}MM`;
    progressFill.style.width = `${(clamped / TOTAL_LAYERS) * 100}%`;
  }

  let current = TOTAL_LAYERS;
  renderFrame(current);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  let pauseTicks = 10;
  setInterval(() => {
    if (pauseTicks > 0) {
      pauseTicks -= 1;
      return;
    }
    current += 1;
    if (current > TOTAL_LAYERS) {
      current = 1;
    }
    renderFrame(current);
    if (current === TOTAL_LAYERS) {
      pauseTicks = 16;
    }
  }, 130);
}

initPrinterAnimation();
