import { useEffect, useRef } from "react";

/**
 * HeroEmblem — dragonfly.xyz-style WebGL hero piece.
 *
 * A Three.js plane running a fragment shader that:
 *   - quantises UVs into chunky pixels (the "pixelated" look)
 *   - pushes the pixel grid around with flowing noise so the emblem
 *     ripples and reforms rather than sitting still
 *   - tints everything in the page's current --theme-contrast accent
 *   - drifts subtly toward the cursor
 *
 * SAFETY: if WebGL is unavailable or anything throws, the component
 * renders a static <img> fallback instead of a dead black box.
 */
export default function HeroEmblem({
  src = "/hero-emblem.png",
  fallbackSrc = "/hero-emblem-px.png",
  className = "",
}) {
  const mountRef = useRef(null);
  const fallbackRef = useRef(null);

  useEffect(() => {
    let renderer, scene, camera, mesh, raf, ro;
    let disposed = false;
    const mount = mountRef.current;
    if (!mount) return;

    const showFallback = () => {
      if (fallbackRef.current) fallbackRef.current.style.opacity = "1";
    };

    (async () => {
      try {
        const THREE = await import("three");

        // Bail cleanly if the browser can't do WebGL at all.
        const probe = document.createElement("canvas");
        const gl =
          probe.getContext("webgl2") ||
          probe.getContext("webgl") ||
          probe.getContext("experimental-webgl");
        if (!gl) {
          showFallback();
          return;
        }

        const accent = () =>
          getComputedStyle(document.documentElement)
            .getPropertyValue("--theme-contrast")
            .trim() || "#fa4c14";

        const w = mount.clientWidth || 480;
        const h = mount.clientHeight || 380;

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        mount.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        const tex = await new THREE.TextureLoader().loadAsync(src);
        tex.minFilter = THREE.NearestFilter;
        tex.magFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;

        const c = new THREE.Color(accent());

        const uniforms = {
          uTex: { value: tex },
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uAccent: { value: new THREE.Vector3(c.r, c.g, c.b) },
          uRes: { value: new THREE.Vector2(w, h) },
          uAspect: { value: 405 / 304 },
          uReveal: { value: 0 },
        };

        const material = new THREE.ShaderMaterial({
          transparent: true,
          uniforms,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position.xy, 0.0, 1.0);
            }
          `,
          fragmentShader: `
            precision highp float;
            varying vec2 vUv;
            uniform sampler2D uTex;
            uniform float uTime;
            uniform vec2  uMouse;
            uniform vec3  uAccent;
            uniform vec2  uRes;
            uniform float uAspect;
            uniform float uReveal;

            // cheap value noise
            float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float noise(vec2 p){
              vec2 i = floor(p), f = fract(p);
              vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(mix(hash(i), hash(i + vec2(1,0)), u.x),
                         mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
            }

            void main() {
              // contain the texture in the viewport, preserving its aspect
              float viewAspect = uRes.x / uRes.y;
              vec2 uv = vUv - 0.5;
              if (viewAspect > uAspect) uv.x *= viewAspect / uAspect;
              else                      uv.y *= uAspect / viewAspect;
              uv += 0.5;

              // --- chunky pixel grid (the dragonfly "pixelated" signature) ---
              // grid gets finer as the reveal completes
              float cells = mix(22.0, 74.0, uReveal);
              vec2 grid = vec2(cells, cells / uAspect);

              // flowing displacement so the pixel blocks churn
              float n = noise(floor(uv * grid) * 0.28 + uTime * 0.22);
              float n2 = noise(floor(uv * grid) * 0.16 - uTime * 0.14);
              vec2 push = vec2(n - 0.5, n2 - 0.5) * 0.055 * (1.0 - uReveal * 0.55);

              // cursor parallax
              push += uMouse * 0.028;

              vec2 quv = (floor((uv + push) * grid) + 0.5) / grid;

              if (quv.x < 0.0 || quv.x > 1.0 || quv.y < 0.0 || quv.y > 1.0) {
                gl_FragColor = vec4(0.0);
                return;
              }

              vec4 t = texture2D(uTex, quv);

              // per-cell flicker: some blocks lag behind the reveal
              float cellRand = hash(floor((uv + push) * grid));
              float appear = smoothstep(cellRand * 0.85, cellRand * 0.85 + 0.25, uReveal);

              // alpha from the texture mask
              float a = t.a * appear;

              // two-tone: accent core, hot white highlights on the busiest cells
              float hi = smoothstep(0.55, 0.95, t.a) * (0.35 + 0.65 * n);
              vec3 col = mix(uAccent, vec3(1.0), hi * 0.55);

              // subtle scanline breathing
              float breathe = 0.85 + 0.15 * sin(uTime * 1.6 + quv.y * 9.0);
              col *= breathe;

              // drop the faintest cells entirely -> sparse, graphic look
              if (a < 0.12) discard;

              gl_FragColor = vec4(col, a * 0.95);
            }
          `,
        });

        mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
        scene.add(mesh);

        // pointer parallax
        const onMove = (e) => {
          const r = mount.getBoundingClientRect();
          uniforms.uMouse.value.set(
            ((e.clientX - r.left) / r.width - 0.5) * 2,
            -((e.clientY - r.top) / r.height - 0.5) * 2
          );
        };
        window.addEventListener("pointermove", onMove, { passive: true });

        // resize
        ro = new ResizeObserver(() => {
          if (!mount || disposed) return;
          const nw = mount.clientWidth, nh = mount.clientHeight;
          if (!nw || !nh) return;
          renderer.setSize(nw, nh, false);
          uniforms.uRes.value.set(nw, nh);
        });
        ro.observe(mount);

        // route changes swap the accent colour
        const accentTimer = setInterval(() => {
          const nc = new THREE.Color(accent());
          uniforms.uAccent.value.set(nc.r, nc.g, nc.b);
        }, 600);

        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const t0 = performance.now();

        const loop = () => {
          if (disposed) return;
          const t = (performance.now() - t0) / 1000;
          uniforms.uTime.value = reduced ? 0 : t;
          // 1.4s reveal, then hold
          uniforms.uReveal.value = reduced ? 1 : Math.min(1, t / 1.4);
          renderer.render(scene, camera);
          raf = requestAnimationFrame(loop);
        };
        loop();

        // cleanup handle
        mount.__cleanup = () => {
          disposed = true;
          cancelAnimationFrame(raf);
          clearInterval(accentTimer);
          window.removeEventListener("pointermove", onMove);
          ro && ro.disconnect();
          tex.dispose();
          material.dispose();
          mesh.geometry.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
        };
      } catch (err) {
        console.warn("[HeroEmblem] WebGL failed, showing fallback:", err);
        showFallback();
      }
    })();

    return () => {
      if (mount && mount.__cleanup) mount.__cleanup();
    };
  }, [src]);

  return (
    <div className={`relative ${className}`}>
      <div ref={mountRef} className="absolute inset-0" />
      {/* static fallback — only becomes visible if WebGL fails */}
      <div
        ref={fallbackRef}
        aria-hidden="true"
        className="absolute inset-0 opacity-0 transition-opacity duration-500 df-emblem-fallback"
        style={{
          background: "var(--theme-contrast)",
          WebkitMaskImage: `url(${fallbackSrc})`,
          maskImage: `url(${fallbackSrc})`,
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
          WebkitMaskSize: "contain",
          maskSize: "contain",
        }}
      />
    </div>
  );
}
