// Whisper dans le navigateur (transformers.js). Le modèle est téléchargé une fois puis gardé en cache.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';

env.allowLocalModels = false;
let asr = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const progress_callback = p => self.postMessage({ type: 'progress', p });
      const opts = data.device === 'webgpu'
        ? { device: 'webgpu', dtype: { encoder_model: data.f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' }, progress_callback }
        : { dtype: 'q8', progress_callback };
      asr = await pipeline('automatic-speech-recognition', data.model, opts);
      self.postMessage({ type: 'ready', device: data.device });
    } else if (data.type === 'run') {
      const out = await asr(data.audio, { language: data.lang || 'french', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
      const text = Array.isArray(out) ? out.map(o => o.text).join(' ') : (out.text || '');
      self.postMessage({ type: 'result', id: data.id, text });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: data.id, phase: data.type, message: String((e && e.message) || e) });
  }
};
