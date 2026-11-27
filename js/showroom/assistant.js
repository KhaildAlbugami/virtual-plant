// The assistant, as a placeholder: the chat panel the real assistant will live in.
// It is NOT connected to a language model. The suggested questions get scripted answers built from the models'
// stored numbers (so the numbers are real), and say so; anything typed freely gets an honest "not connected yet".
// The real version will answer by running the models and always name the model and inputs it used.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** suggestions: [{ q, answer() -> { html, source } }] */
export function createAssistant({ el, suggestions, onOpenChange = () => {} }) {
  el.innerHTML = `
    <div class="ask-c" role="dialog" aria-label="Assistant">
      <header class="ask-h">
        <div class="ask-id"><span class="ask-av" aria-hidden="true"><i></i></span><div><b>Assistant</b><span class="chip coming"><i></i>Preview · not connected</span></div></div>
        <button class="icon ask-x" id="askClose" aria-label="Close the assistant"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </header>
      <div class="ask-log" id="askLog" aria-live="polite"></div>
      <div class="ask-sug" id="askSug">${suggestions.map((s, i) => `<button data-i="${i}">${esc(s.q)}</button>`).join('')}</div>
      <form class="ask-in" id="askForm">
        <input id="askQ" type="text" placeholder="Ask about a machine…" autocomplete="off" aria-label="Your question">
        <button class="ask-send" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </form>
      <p class="ask-foot">Preview: suggested questions get scripted answers from the models' stored numbers. The real assistant will run the models and always name the model and inputs it used.</p>
    </div>`;
  const log = el.querySelector('#askLog'), q = el.querySelector('#askQ');
  let busy = false;

  const say = (who, html, extra = '') => {
    const m = document.createElement('div');
    m.className = `msg ${who}`;
    m.innerHTML = `<div class="bub">${html}</div>${extra}`;
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  };
  say('bot', `<p>Hello. Soon I'll answer questions about your plant by <b>running the models</b>, and I'll always tell you which model and which inputs I used.</p>
    <p>I'm not connected yet. Try one of the questions below to see how answers will look.</p>`);

  async function ask(text, sug) {
    if (busy || !text.trim()) return;
    busy = true;
    say('me', esc(text));
    const typing = say('bot typing', '<span class="dots"><i></i><i></i><i></i></span>');
    await new Promise((r) => setTimeout(r, 650));
    typing.remove();
    if (sug) {
      const a = sug.answer();
      say('bot', a.html, `<div class="src"><span class="chip coming"><i></i>Scripted preview</span><span>${esc(a.source)}</span></div>`);
    } else {
      say('bot', `<p>I can't answer that yet: I'm not connected to the models in this preview.</p>
        <p>When I am, I'll find the right model for your question, run it, and show the answer with the model and inputs I used.</p>`);
    }
    busy = false;
  }
  el.querySelectorAll('#askSug button').forEach((b) => (b.onclick = () => ask(suggestions[+b.dataset.i].q, suggestions[+b.dataset.i])));
  el.querySelector('#askForm').onsubmit = (e) => {
    e.preventDefault();
    const text = q.value; q.value = '';
    const sug = suggestions.find((s) => s.q.toLowerCase() === text.trim().toLowerCase());
    ask(text, sug);
  };
  q.onkeydown = (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); };
  el.querySelector('#askClose').onclick = () => close();

  function open() {
    el.hidden = false;
    requestAnimationFrame(() => { el.classList.add('in'); q.focus(); });
    onOpenChange(true);
  }
  function close() {
    if (el.hidden) return;
    el.classList.remove('in');
    setTimeout(() => { if (!el.classList.contains('in')) el.hidden = true; }, 320);
    onOpenChange(false);
  }
  return { open, close, toggle: () => (el.hidden ? open() : close()), get isOpen() { return !el.hidden && el.classList.contains('in'); } };
}
