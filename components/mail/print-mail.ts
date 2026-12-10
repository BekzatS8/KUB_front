// Печать письма (замечание 10.12.2026): письмо или черновик открывается в
// скрытой рамке и уходит в окно печати браузера. Скрипты в рамке запрещены
// политикой безопасности; HTML писем сервер уже очистил.

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function printMail(opts: {
  subject: string;
  meta: [string, string][]; // «От», «Кому», «Дата»…
  html?: string;
  text?: string;
  showRemoteImages?: boolean;
}) {
  const img = opts.showRemoteImages ? "data: cid: https: http: blob:" : "data: cid: blob:";
  const body = opts.html?.trim()
    ? opts.html
    : `<pre style="white-space:pre-wrap;font-family:inherit;margin:0">${esc(opts.text || "")}</pre>`;
  const meta = opts.meta
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><span style="color:#64748b">${esc(k)}:</span> ${esc(v)}</div>`)
    .join("");
  const doc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:;">
<title>${esc(opts.subject || "Письмо")}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;margin:24px;word-wrap:break-word;overflow-wrap:anywhere}
h1{font-size:20px;margin:0 0 12px}.meta{font-size:13px;line-height:1.6;padding-bottom:12px;margin-bottom:16px;border-bottom:1px solid #e2e8f0}
img{max-width:100%;height:auto}table{max-width:100%}a{color:#2563eb}</style>
</head><body><h1>${esc(opts.subject || "(без темы)")}</h1><div class="meta">${meta}</div>${body}</body></html>`;

  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const w = frame.contentWindow;
  if (!w) {
    frame.remove();
    return;
  }
  w.document.open();
  w.document.write(doc);
  w.document.close();
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  w.addEventListener("afterprint", cleanup);
  setTimeout(() => {
    w.focus();
    w.print();
    cleanup();
  }, 300);
}
