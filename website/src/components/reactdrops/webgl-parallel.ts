export type KhrParallelShaderCompile = {
  COMPLETION_STATUS_KHR: number;
};

export interface AsyncProgramTask {
  program: WebGLProgram;
  shaders: WebGLShader[];
  parallel: KhrParallelShaderCompile | null;
  polledFrames: number;
  lastPollTime: number;
  linked: boolean;
  failed: boolean;
  error: Error | null;
}

const INTEGRATED_OR_SW_GPU_RE =
  /amd radeon\(tm\) graphics|radeon vega|intel\(r\).*(uhd|iris|hd graphics|arc)|apple gpu|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic render/i;

let cachedConstrainedGpu: boolean | null = null;

/** Detect integrated/software/memory-constrained GPUs cleanly and cache the result. */
export function isConstrainedGpu(gl?: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (cachedConstrainedGpu === true) return true;

  if (gl && typeof gl.getExtension === 'function') {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        if (renderer) {
          cachedConstrainedGpu = INTEGRATED_OR_SW_GPU_RE.test(renderer);
          return cachedConstrainedGpu;
        }
      }
    } catch {
      // Ignore debug info access restrictions
    }
  }

  if (cachedConstrainedGpu !== null) return cachedConstrainedGpu;

  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mem = nav.deviceMemory;
    const cores = navigator.hardwareConcurrency;
    if ((typeof mem === 'number' && mem <= 4) || (typeof cores === 'number' && cores <= 4)) {
      cachedConstrainedGpu = true;
      return true;
    }
  }

  return false;
}

/** Lightweight hint safe to read outside a WebGL context (falls back conservatively if unknown). */
export function hasConstrainedGpuHint(): boolean {
  return cachedConstrainedGpu === true || isConstrainedGpu(null);
}

/**
 * Begin compiling vertex/fragment shaders and linking a WebGL program without
 * synchronously stalling on `COMPILE_STATUS` / `LINK_STATUS`.
 */
export function startProgramCompile(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  beforeLink?: (program: WebGLProgram) => void,
): AsyncProgramTask | null {
  isConstrainedGpu(gl);
  const program = gl.createProgram();
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  if (!program || !vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    return null;
  }

  gl.shaderSource(vertex, vertexSource);
  gl.compileShader(vertex);
  gl.shaderSource(fragment, fragmentSource);
  gl.compileShader(fragment);

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  beforeLink?.(program);
  gl.linkProgram(program);

  const parallel = gl.getExtension('KHR_parallel_shader_compile') as KhrParallelShaderCompile | null;

  return {
    program,
    shaders: [vertex, fragment],
    parallel: parallel && typeof parallel.COMPLETION_STATUS_KHR === 'number' ? parallel : null,
    polledFrames: 0,
    lastPollTime: 0,
    linked: false,
    failed: false,
    error: null,
  };
}

/**
 * Poll non-blocking parallel shader compilation status. Returns `true` only once
 * linking succeeded; throws nothing on pending, records `.error` on failure.
 */
export function pollProgramReady(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  task: AsyncProgramTask | null,
): boolean {
  if (!task || task.failed) return false;
  if (task.linked) return true;
  if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
    task.failed = true;
    return false;
  }

  // Always yield at least one animation frame after compile/link submission so
  // driver background threads can progress before querying status parameters.
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (task.polledFrames++ === 0) {
    task.lastPollTime = now;
    return false;
  }

  if (task.parallel) {
    if (now - task.lastPollTime < 32) return false;
    task.lastPollTime = now;
    const completed = gl.getProgramParameter(task.program, task.parallel.COMPLETION_STATUS_KHR);
    if (!completed) return false;
  } else if (task.polledFrames === 2 && now - task.lastPollTime < 16) {
    return false;
  }

  const linked = Boolean(gl.getProgramParameter(task.program, gl.LINK_STATUS));
  if (!linked) {
    const shaderError = task.shaders
      .map((s) => (gl.getShaderParameter(s, gl.COMPILE_STATUS) ? '' : gl.getShaderInfoLog(s)))
      .find(Boolean);
    const programError = gl.getProgramInfoLog(task.program);
    cleanupProgramTask(gl, task, true);
    task.failed = true;
    task.error = new Error(shaderError || programError || 'WebGL program link failed');
    return false;
  }

  cleanupShadersOnly(gl, task);
  task.linked = true;
  return true;
}

function cleanupShadersOnly(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  task: AsyncProgramTask,
) {
  for (const shader of task.shaders) gl.deleteShader(shader);
  task.shaders.length = 0;
}

export function cleanupProgramTask(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  task: AsyncProgramTask | null,
  deleteProgram = true,
) {
  if (!task) return;
  cleanupShadersOnly(gl, task);
  if (deleteProgram) gl.deleteProgram(task.program);
}
