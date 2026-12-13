export function enablePromptCopy(document, clipboard) {
  const copy = document.getElementById('copy-prompt');
  const prompt = document.getElementById('local-prompt');
  const status = document.getElementById('copy-status');
  if (!copy || !prompt || !status || typeof clipboard?.writeText !== 'function') return;

  copy.hidden = false;
  let pending = false;
  copy.onclick = async () => {
    if (pending) return;
    pending = true;
    status.textContent = 'Copying…';
    try {
      await clipboard.writeText(prompt.innerText.trim());
      status.textContent = 'Copied';
    } catch {
      status.textContent = 'Copy blocked. Select the prompt and copy it manually.';
    } finally {
      pending = false;
    }
  };
}
