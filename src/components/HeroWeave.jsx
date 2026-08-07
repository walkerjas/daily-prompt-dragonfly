import { useEffect, useRef } from "react";

/**
 * HeroWeave — a generative WebGL "weave" (warp + weft strands crossing and
 * drifting) for the free space right of the Board headline.
 *
 * Pure generative: no image, no subject to get wrong. Two families of strands
 * (horizontal warp, vertical weft) wave and cross; crossings glow brighter,
 * giving the interlaced fabric look.
 *
 * PRIMARY: raw WebGL fragment shader on a fullscreen quad.
 * FALLBACK: if WebGL is unavailable, a Canvas2D loop draws the same weave math
 *            as stroked wavy lines, so the space is never dead and the motion
 *            can be verified without a GPU.
 *
 * SAFETY: any failure falls back to the Canvas2D weave; reduced-motion freezes
 * a single static frame.
 */
export default function HeroWeave({ className = "" }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const accent = () => {
      const v = getComputedStyle(document.documentElement)
        .getPropertyValue("--theme-contrast")
        .trim();
      // hex -> rgb
      if (v && v[0] === "#") {
        const n = parseInt(v.slice(1), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
      return [250, 76, 20];
    };

    const STR = `precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec2 uAccent;
      uniform vec2 uRes;
      uniform vec2 uMouse;

      void main() {
        vec2 uv = vUv;
        uv += uMouse * 0.03;                 // cursor parallax

        const int N = 7;
        float hW = 0.0;
        float vW = 0.0;
        for (int i = 0; i < N; i++) {
          float baseY = (float(i) + 0.5) / float(N);
          float wave = 0.055 * sin(uv.x * 9.0 + uTime * 0.8 + float(i) * 0.7);
          float d = abs(uv.y - (baseY + wave));
          hW = max(hW, smoothstep(0.022, 0.0, d));
        }
        for (int j = 0; j < N; j++) {
          float baseX = (float(j) + 0.5) / float(N);
          float wave = 0.055 * sin(uv.y * 9.0 - uTime * 0.8 + float(j) * 0.7);
          float d = abs(uv.x - (baseX + wave));
          vW = max(vW, smoothstep(0.022, 0.0, d));
        }

        float w = max(hW, vW);
        float cross = hW * vW * 2.6;        // interlace glow
        float bright = w + cross;

        // edge fade into black so strands dissolve at the frame
        float edge =
          smoothstep(0.0, 0.12, uv.x) * smoothstep(1.0, 0.88, uv.x) *
          smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.88, uv.y);

        vec3 col = vec3(uAccent.x, uAccent.y, uAccent.z) * bright;
        float a = clamp(bright * edge, 0.0, 1.0) * 0.95;
        gl_FragColor = vec4(col, a);
      }`;

    const VTX = `attribute vec2 p; varying vec2 vUv;
      void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

    const cleanup = { current: null };

    // ---- try WebGL -------------------------------------------------------
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) throw new Error("no webgl");

      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VTX));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, STR));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
        throw new Error("link failed");
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const uTime = gl.getUniformLocation(prog, "uTime");
      const uAccent = gl.getUniformLocation(prog, "uAccent");
      const uRes = gl.getUniformLocation(prog, "uRes");
      const uMouse = gl.getUniformLocation(prog, "uMouse");

      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      mount.appendChild(canvas);

      const resize = () => {
        const w = mount.clientWidth || 480;
        const h = mount.clientHeight || 380;
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uRes, w, h);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(mount);

      const mouse = { x: 0, y: 0 };
      const onMove = (e) => {
        const r = mount.getBoundingClientRect();
        mouse.x = (e.clientX - r.left) / r.width - 0.5;
        mouse.y = -((e.clientY - r.top) / r.height - 0.5);
      };
      window.addEventListener("pointermove", onMove, { passive: true });

      let raf;
      const t0 = performance.now();
      const loop = () => {
        const t = reduced ? 0 : (performance.now() - t0) / 1000;
        const [r, g, b] = accent();
        gl.uniform1f(uTime, t);
        gl.uniform2f(uAccent, r / 255, g / 255, b / 255);
        gl.uniform2f(uMouse, mouse.x, mouse.y);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!reduced) raf = requestAnimationFrame(loop);
      };
      loop();

      cleanup.current = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener("pointermove", onMove);
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      };
    } catch (err) {
      // ---- Canvas2D fallback -------------------------------------------------
      const canvas = document.createElement("canvas");
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      mount.appendChild(canvas);
      const ctx = canvas.getContext("2d");
      const N = 7;

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = (mount.clientWidth || 480) * dpr;
        canvas.height = (mount.clientHeight || 380) * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(mount);

      let raf;
      const t0 = performance.now();
      const draw = () => {
        const w = mount.clientWidth || 480;
        const h = mount.clientHeight || 380;
        const [r, g, b] = accent();
        ctx.clearRect(0, 0, w, h);
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        const step = 5;
        const edge = (v) =>
          Math.min(Math.min(v, 1 - v) / 0.12, 1); // fade to frame
        for (let i = 0; i < N; i++) {
          const baseY = ((i + 0.5) / N) * h;
          // warp (horizontal-ish strands waving in y)
          ctx.beginPath();
          for (let x = 0; x <= w; x += step) {
            const t = reduced ? 0 : (performance.now() - t0) / 1000;
            const y =
              baseY +
              0.055 * h * Math.sin((x / w) * 9 + t * 0.8 + i * 0.7);
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${r},${g},${b},${0.85 * edge(baseY / h)})`;
          ctx.stroke();
        }
        for (let j = 0; j < N; j++) {
          const baseX = ((j + 0.5) / N) * w;
          // weft (vertical-ish strands waving in x)
          ctx.beginPath();
          for (let y = 0; y <= h; y += step) {
            const t = reduced ? 0 : (performance.now() - t0) / 1000;
            const x =
              baseX +
              0.055 * w * Math.sin((y / h) * 9 - t * 0.8 + j * 0.7);
            y === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${r},${g},${b},${0.85 * edge(baseX / w)})`;
          ctx.stroke();
        }
        if (!reduced) raf = requestAnimationFrame(draw);
      };
      draw();

      cleanup.current = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      };
    }

    return () => {
      if (cleanup.current) cleanup.current();
    };
  }, []);

  return <div ref={mountRef} className={`relative overflow-hidden ${className}`} />;
}
