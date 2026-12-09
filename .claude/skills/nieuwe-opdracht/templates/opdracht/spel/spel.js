import { manifest, checkCode, unveil, progress, markSolved, clearSolved } from '/opdrachten/assets/opdracht.js';

const $ = (s) => document.querySelector(s);
const m = await manifest('../');

function solved() {
  markSolved(m.id);
  $('#reveal').textContent = unveil(m.code.beloning);
  $('#puzzle').hidden = true;
  $('#done').hidden = false;
  $('#done-title').focus();
}

$('#code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#code');
  const ok = await checkCode(m.id, input.value, m.code.hash);
  input.setAttribute('aria-invalid', String(!ok));
  $('#feedback').textContent = ok ? '' : 'Dat klopt niet. Probeer opnieuw.';
  if (ok) solved();
});

$('#reset').addEventListener('click', () => {
  clearSolved(m.id);
  $('#code').value = '';
  $('#done').hidden = true;
  $('#puzzle').hidden = false;
});

if (progress()[m.id]) solved();
