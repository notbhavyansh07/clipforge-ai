import * as THREE from 'three';

/**
 * Relativistic Interstellar-style Black Hole Accretion Disk GLSL shader:
 * - Differential Keplerian swirl (inner edge spins faster)
 * - Procedural multi-octave plasma filaments
 * - Relativistic Doppler beaming (approaching side hotter/brighter)
 */
export function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.1;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float r = length(vPos.xy);
        float angle = atan(vPos.y, vPos.x);

        // Normalized radial band from inner ISCO (1.3) to outer rim (4.2)
        float t = clamp((r - 1.3) / 2.9, 0.0, 1.0);
        float edgeFade = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.65, 1.0, t));

        // Keplerian differential angular velocity
        float swirl = angle + uTime * (2.6 / (0.45 + t * 1.4));
        float rings = fbm(vec2(r * 4.5, swirl * 2.0));
        float streaks = fbm(vec2(r * 9.0 - uTime * 0.4, swirl * 5.0));
        float intensity = (0.45 + 0.55 * rings) * (0.5 + 0.5 * streaks) * edgeFade;

        // Relativistic Doppler beaming (left side approaching = brighter/whiter)
        float doppler = 1.0 + 0.42 * cos(angle + 0.5);
        intensity *= doppler;

        vec3 hotCore = vec3(1.0, 0.96, 0.85);
        vec3 amber = vec3(0.98, 0.58, 0.12);
        vec3 deepRed = vec3(0.55, 0.12, 0.05);
        vec3 col = mix(hotCore, amber, smoothstep(0.05, 0.45, t));
        col = mix(col, deepRed, smoothstep(0.45, 0.95, t));

        gl_FragColor = vec4(col * intensity * 1.9, clamp(intensity * 1.35, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Rayleigh-scattering Fresnel atmospheric rim-glow shader for Geo Globe 3D.
 */
export function createAtmosphereMaterial(colorHex = '#38BDF8'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(0.72 - dot(vNormal, vViewDir), 3.2);
        gl_FragColor = vec4(uColor, clamp(rim * 1.4, 0.0, 0.9));
      }
    `,
  });
}
