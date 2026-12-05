import * as THREE from 'three';

/**
 * Rayleigh-scattering Fresnel atmospheric rim-glow shader for Geo Globe 3D & Kurzgesagt Earth.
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
