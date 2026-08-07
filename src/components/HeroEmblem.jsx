import { useEffect, useRef } from "react";

/**
 * HeroEmblem — dragonfly.xyz-style WebGL hero piece (faithful port of their
 * site-pre-footer shader, adapted to our white-on-transparent emblem mask).
 *
 * Motion model, taken from their real fragment shader:
 *   1. STABLE pixel grid   — UVs are quantised into chunky, non-moving cells.
 *   2. PER-COLUMN SCROLL   — each column drifts vertically at its own speed
 *                            (abs(random(column))), wrapping. This is their
 *                            "matrix" motion and the signature look.
 *   3. EDGE DETECTION       — a rim is drawn where the mask gradient is steep,
 *                            brightened toward white.
 *   4. CURSOR GLOW          — a light follows the pointer (their mouse-trail,
 *                            approximated without a ping-pong trail texture).
 *   5. REVEAL               — columns rise into place on load, then settle.
 *
 * Everything is tinted in the page's current --theme-contrast accent.
 *
 * SAFETY: if WebGL is unavailable or anything throws, the component renders a
 * static CSS-mask fallback instead of a dead black box.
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
          uMouse: { value: new THREE.Vector2(0.5, 0.5) },
          uAccent: { value: new THREE.Vector3(c.r, c.g, c.b) },
          uRes: { value: new THREE.Vector2(w, h) },
          uAspect: { value: 405 / 304 },
          uReveal: { value: 0 },
          uGranularity: { value: 30.0 }, // px per pixel-cell; higher = smaller pixels
          uScroll: { value: 0.05 }, // master column-scroll speed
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
            uniform vec2  uMouse;     // 0..1 screen space
            uniform vec3  uAccent;
            uniform vec2  uRes;
            uniform float uAspect;    // texture w/h
            uniform float uReveal;
            uniform float uGranularity;
            uniform float uScroll;

            float hash(float n){ return fract(sin(n) * 43758.5453); }

            void main() {
              vec2 screenUV = vUv;

              // -------- STABLE PIXEL GRID (dragonfly signature) --------
              vec2 division = uRes / uGranularity;
              vec2 d = 1.0 / division;
              vec2 cell = d * (floor(screenUV / d) + 0.5);

              // -------- PER-COLUMN MATRIX SCROLL --------
              float colNoise = hash(floor(cell.x * division.x));
              vec2 sampleUV = cell;
              // entrance: columns rise into place, then settle
              sampleUV.y += (1.0 - uReveal) * (0.6 + colNoise * 0.8);
              // continuous drift, each column its own speed, wrapping
              sampleUV.y += uTime * uScroll * (0.4 + abs(colNoise));
              sampleUV.y = fract(sampleUV.y);

              // -------- MEDIA MAPPING (contain) --------
              vec2 finalUV = sampleUV;
              vec2 centered = finalUV - 0.5;
              float ratio = (uRes.x / uRes.y) / uAspect;
              if (ratio > 1.0) centered.y /= ratio; else centered.x *= ratio;
              finalUV = centered + 0.5;

              if (finalUV.x < 0.0 || finalUV.x > 1.0 ||
                  finalUV.y < 0.0 || finalUV.y > 1.0) {
                gl_FragColor = vec4(0.0);
                return;
              }

              vec4 t = texture2D(uTex, finalUV);
              float m = t.a;

              // -------- EDGE DETECTION (rim highlight) --------
              float texel = 1.0 / 256.0;
              float l  = texture2D(uTex, finalUV + vec2(-texel, 0.0)).a;
              float r  = texture2D(uTex, finalUV + vec2( texel, 0.0)).a;
              float u  = texture2D(uTex, finalUV + vec2(0.0,  texel)).a;
              float dn = texture2D(uTex, finalUV + vec2(0.0, -texel)).a;
              float edge = length(vec2(r - l, u - dn));
              edge = smoothstep(0.02, 0.30, edge);

              // -------- CURSOR GLOW --------
              float md = distance(vUv, uMouse);
              float glow = smoothstep(0.18, 0.0, md);

              // -------- COLOUR --------
              vec3 col = mix(uAccent, vec3(1.0), edge * 0.7 + glow * 0.5);

              float a = m;
              a *= smoothstep(0.0, 0.25, uReveal); // entrance fade
              if (a < 0.08) discard;               // sparse, graphic look

              gl_FragColor = vec4(col, a);
            }
          `,
        });

        mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
        scene.add(mesh);

        // pointer parallax + glow position
        const onMove = (e) => {
          const r = mount.getBoundingClientRect();
          uniforms.uMouse.value.set(
            (e.clientX - r.left) / r.width,
            1.0 - (e.clientY - r.top) / r.height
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
          WebkitMaskImage: `url(${fallbackSrc})`,
          // give the mask vertical room so the scroll animation travels
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center",
        }}
      />
    </div>
  );
}
