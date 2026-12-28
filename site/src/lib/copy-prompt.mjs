export function enablePromptCopy(document, clipboard) {
  if (typeof clipboard?.writeText !== 'function') return;
  for (const block of document.querySelectorAll('.prose pre')) {
    const controls = document.createElement('div');
    controls.className = 'copy-controls';
    const button = document.createElement('button');
    button.type = 'button';
    const language = block.dataset.language;
    const shell = ['bash', 'sh', 'shell', 'powershell', 'zsh'].includes(language);
    const prompt = language === 'text';
    button.textContent = shell ? 'Copy commands' : prompt ? 'Copy prompt' : 'Copy text';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    controls.append(button, status);
    block.before(controls);
    bindCopy(button, block, status, clipboard);
  }
  const copy = document.getElementById('copy-prompt');
  const prompt = document.getElementById('local-prompt');
  const status = document.getElementById('copy-status');
  if (copy && prompt && status) bindCopy(copy, prompt, status, clipboard);
}

function bindCopy(copy, prompt, status, clipboard) {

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
      status.textContent = 'Copy blocked. Select the text and copy it manually.';
    } finally {
      pending = false;
    }
  };
}
