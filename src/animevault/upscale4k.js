/**
 * Real-time 4K upscaler for anime episodes.
 *
 * Draws the playing <video> through a WebGL2 Catmull-Rom bicubic filter and a
 * contrast-adaptive sharpen pass onto a 3840 x 2160 canvas. Runs entirely on
 * the viewer's GPU. No frame leaves the device.
 */

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uFit;
uniform vec3 uSharp;
in vec2 vUv;
out vec4 outColor;

vec3 bicubic(vec2 uv) {
  vec2 tc = uv / uTexel - 0.5;
  vec2 base = floor(tc);
  vec2 f = tc - base;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  float wx[4];
  float wy[4];
  wx[0] = -0.5 * f3.x + f2.x - 0.5 * f.x;
  wx[1] = 1.5 * f3.x - 2.5 * f2.x + 1.0;
  wx[2] = -1.5 * f3.x + 2.0 * f2.x + 0.5 * f.x;
  wx[3] = 0.5 * f3.x - 0.5 * f2.x;
  wy[0] = -0.5 * f3.y + f2.y - 0.5 * f.y;
  wy[1] = 1.5 * f3.y - 2.5 * f2.y + 1.0;
  wy[2] = -1.5 * f3.y + 2.0 * f2.y + 0.5 * f.y;
  wy[3] = 0.5 * f3.y - 0.5 * f2.y;
  vec2 lo = uTexel * 0.5;
  vec2 hi = vec2(1.0) - lo;
  vec3 sum = vec3(0.0);
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec2 at = (base + vec2(float(i), float(j)) + 0.5) * uTexel;
      sum += texture(uTex, clamp(at, lo, hi)).rgb * wx[i] * wy[j];
    }
  }
  return sum;
}

void main() {
  vec2 uv = (vUv - 0.5) * uFit + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 px = uTexel;
  vec3 c = bicubic(uv);
  vec3 s = texture(uTex, uv + vec2(0.0, -px.y)).rgb;
  vec3 e = texture(uTex, uv + vec2(px.x, 0.0)).rgb;
  vec3 w = texture(uTex, uv + vec2(-px.x, 0.0)).rgb;
  vec3 so = texture(uTex, uv + vec2(0.0, px.y)).rgb;
  vec3 blur = (s + e + w + so) * 0.25;
  vec3 lw = vec3(0.299, 0.587, 0.114);
  float lc = dot(c, lw);
  float lb = dot(blur, lw);
  float ls = dot(s, lw);
  float le = dot(e, lw);
  float lwv = dot(w, lw);
  float lso = dot(so, lw);
  float lmin = min(lc, min(min(ls, le), min(lwv, lso)));
  float lmax = max(lc, max(max(ls, le), max(lwv, lso)));
  float local = clamp((lmax - lmin) / max(lmax, 0.001), 0.0, 1.0);
  float amount = uSharp.x * (0.4 + 0.6 * local);
  vec3 sharp = c + (c - blur) * amount * (0.25 + abs(lc - lb));
  outColor = vec4(clamp(sharp, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log || "Upscaler shader failed to compile.");
  }
  return shader;
}

export class Upscale4K {
  constructor(canvas, video, options = {}) {
    this.canvas = canvas;
    this.video = video;
    this.onStats = options.onStats || null;
    this.onError = options.onError || null;
    this.targetWidth = options.width || 3840;
    this.targetHeight = options.height || 2160;
    this.sharpen = options.sharpen ?? 0.65;
    this.running = false;
    this.disposed = false;
    this.frames = 0;
    this.windowStart = 0;
    this.fps = 0;
    this.raf = 0;
    this.vfc = 0;
    this.gl = null;
  }

  start() {
    if (this.running) return true;
    const canvas = this.canvas;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      this.onError?.("This browser cannot start the 4K upscaler (WebGL2 is not available).");
      return false;
    }
    this.gl = gl;
    this.canvas.width = this.targetWidth;
    this.canvas.height = this.targetHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(program, 0, "aPos");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      this.onError?.("The 4K upscaler could not start on this GPU.");
      return false;
    }
    gl.useProgram(program);
    this.program = program;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buffer = buffer;

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texture = texture;

    this.uTex = gl.getUniformLocation(program, "uTex");
    this.uTexel = gl.getUniformLocation(program, "uTexel");
    this.uFit = gl.getUniformLocation(program, "uFit");
    this.uSharp = gl.getUniformLocation(program, "uSharp");

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.running = true;
    this.windowStart = performance.now();
    this.frames = 0;

    const video = this.video;
    if (typeof video.requestVideoFrameCallback === "function") {
      const onFrame = () => {
        if (!this.running) return;
        this.draw();
        this.vfc = video.requestVideoFrameCallback(onFrame);
      };
      this.vfc = video.requestVideoFrameCallback(onFrame);
    }
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (typeof video.requestVideoFrameCallback !== "function") this.draw();
    };
    this.raf = requestAnimationFrame(loop);
    return true;
  }

  draw() {
    const gl = this.gl;
    const video = this.video;
    if (!gl || this.disposed) return;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    try {
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      const sw = video.videoWidth;
      const sh = video.videoHeight;
      const targetAspect = this.targetWidth / this.targetHeight;
      const srcAspect = sw / sh;
      let fitX = 1;
      let fitY = 1;
      if (srcAspect > targetAspect) fitY = targetAspect / srcAspect;
      else fitX = srcAspect / targetAspect;
      gl.uniform1i(this.uTex, 0);
      gl.uniform2f(this.uTexel, 1 / sw, 1 / sh);
      gl.uniform2f(this.uFit, fitX, fitY);
      gl.uniform3f(this.uSharp, this.sharpen, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      this.frames += 1;
      const now = performance.now();
      if (now - this.windowStart >= 1000) {
        this.fps = Math.round((this.frames * 1000) / (now - this.windowStart));
        this.frames = 0;
        this.windowStart = now;
        this.onStats?.({ fps: this.fps, width: this.targetWidth, height: this.targetHeight, sourceWidth: sw, sourceHeight: sh });
      }
    } catch (error) {
      this.onError?.(error instanceof Error ? error.message : "The 4K upscaler stopped.");
      this.stop();
    }
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.vfc && typeof this.video.cancelVideoFrameCallback === "function") {
      try {
        this.video.cancelVideoFrameCallback(this.vfc);
      } catch {
        /* noop */
      }
    }
    this.vfc = 0;
    const gl = this.gl;
    if (gl) {
      try {
        if (this.texture) gl.deleteTexture(this.texture);
        if (this.buffer) gl.deleteBuffer(this.buffer);
        if (this.program) gl.deleteProgram(this.program);
      } catch {
        /* noop */
      }
    }
    this.gl = null;
  }

  dispose() {
    this.stop();
    this.disposed = true;
  }
}
