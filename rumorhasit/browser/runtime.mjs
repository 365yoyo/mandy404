import { messages } from "./experiment.mjs";

export const MODEL = "Qwen2.5-1.5B-Instruct-q4f32_1-MLC";
export const WEBLLM = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js";

export async function checkGPU() {
  if (!isSecureContext || !navigator.gpu) {
    throw new Error("WebGPU is unavailable. Use a WebGPU-capable browser on localhost or HTTPS.");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error("WebGPU found no usable GPU adapter. Check browser hardware acceleration.");
  return adapter;
}

export async function loadModel(model, onProgress, metrics) {
  const { CreateMLCEngine, prebuiltAppConfig, hasModelInCache } = await import(WEBLLM);
  const entry = prebuiltAppConfig.model_list.find(({ model_id }) => model_id === model);
  if (!entry) throw new Error("The pinned WebLLM build does not list the requested model.");
  const appConfig = { ...prebuiltAppConfig, model_list: [entry] };
  if (metrics) {
    try {
      metrics.cachedWeights = await hasModelInCache(model, appConfig);
    } catch (error) {
      metrics.cacheCheckError = error.message ?? String(error);
    }
  }
  return CreateMLCEngine(model, {
    appConfig, initProgressCallback: onProgress,
  }, { context_window_size: 4096 });
}

export async function complete(engine, model, kind, instruction, input, metrics) {
  const reply = await engine.chat.completions.create({
    model,
    messages: messages(instruction, input),
    stream: false,
    temperature: 0.2,
    max_tokens: kind === "recall" ? 700 : 2048,
  });
  const choice = reply.choices[0];
  const finish = choice?.finish_reason;
  const answer = choice?.message?.content;
  if (metrics) Object.assign(metrics, { finish, usage: reply.usage, response: answer });
  if (finish === "length") throw new Error("Generation reached its token limit. The partial result was discarded.");
  if (finish !== "stop" || typeof answer !== "string" || !answer.trim()) {
    throw new Error("The model returned an incomplete or empty response.");
  }
  return answer;
}

export async function readJSON(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(`Unable to load ${file} (HTTP ${response.status}).`);
  return response.json();
}
