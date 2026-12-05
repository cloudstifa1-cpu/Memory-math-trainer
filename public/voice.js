// Offline voice answers with Vosk (runs inside the app). The mic stays open for the whole session.
import { createVoskClient } from './vosk/vosk.wasm.js';
export const WORDS = ['zero', 'oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty',
  'ninety', 'hundred', 'thousand', 'million', 'billion', 'trillion', 'and', 'point', 'minus', 'negative', 'yes', 'yeah', 'yep', 'no', 'nope'];
const url = p => new URL(p, location.href).href;
let client, loading, stream, ctx, node, rec, onF, onP;
export const voskSupported = () => typeof WebAssembly === 'object' && !!navigator.mediaDevices?.getUserMedia;
export function voskLoad() {
  if (client) return Promise.resolve(client);
  return loading ||= createVoskClient({ modelUrl: url('vosk/model.tar.gz'), workerUrl: url('vosk/vosk.worker.js'), wasmUrl: url('vosk/vosk.wasm') })
    .then(c => (client = c), e => { loading = null; throw e || new Error('Voice did not load'); });
}
export async function voskStart(onFinal, onPartial) {
  await voskLoad();
  voskStop();
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  ctx = new AudioContext();
  onF = onFinal; onP = onPartial; fresh();
  const src = ctx.createMediaStreamSource(stream);
  node = ctx.createScriptProcessor(4096, 1, 1);
  node.onaudioprocess = e => { try { rec?.acceptWaveform(e.inputBuffer); } catch {} };
  src.connect(node); node.connect(ctx.destination);
  if (ctx.state === 'suspended') await ctx.resume();
}
// A brand-new listener for each question, so words from the last answer can't mix into this one.
function fresh() {
  try { rec?.remove(); } catch {}
  const r = rec = new client.KaldiRecognizer(ctx.sampleRate, JSON.stringify([...WORDS, '[unk]']));
  r.on('result', m => { const t = m?.result?.text; if (t && r === rec) onF(t); });
  r.on('partialresult', m => { const t = m?.result?.partial; if (t && r === rec) onP(t); });
}
export function voskReset() { if (client && ctx) fresh(); }
export function voskStop() {
  try { node?.disconnect(); } catch {}
  stream?.getTracks().forEach(t => t.stop());
  try { ctx?.close(); } catch {}
  try { rec?.remove(); } catch {}
  node = stream = ctx = rec = null;
}
