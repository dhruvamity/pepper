"use client";

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/lib/client/player/store";
import { mix } from "../kit/color";
import { cx } from "../kit/cx";

/**
 * Salt's ambient visual, after the noise-driven orb of the Interactive Web sections' Murmur hero.
 * A single fragment shader on one triangle stands in for its three.js mesh, so nothing is added to
 * the dependencies. It is loaded only inside Salt.
 */

const VERTEX = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `
precision mediump float;
uniform vec2 uSize; uniform float uTime; uniform float uAmp; uniform vec3 uA; uniform vec3 uB;
vec3 hash(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return -1.0 + 2.0*fract(sin(p)*43758.5453); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f);
  return mix(mix(mix(dot(hash(i),f), dot(hash(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x), mix(dot(hash(i+vec3(0,1,0)),f-vec3(0,1,0)), dot(hash(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(hash(i+vec3(0,0,1)),f-vec3(0,0,1)), dot(hash(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x), mix(dot(hash(i+vec3(0,1,1)),f-vec3(0,1,1)), dot(hash(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}
void main(){
  vec2 uv = (gl_FragCoord.xy*2.0 - uSize) / min(uSize.x, uSize.y);
  float r = length(uv);
  vec2 dir = uv / max(r, 0.0001);
  float edge = 0.64 * (1.0 + uAmp * noise(vec3(dir*1.4, uTime*0.45)));
  if (r > edge) { float halo = pow(max(0.0, 1.0 - (r - edge)/(1.0 - edge)), 2.0) * 0.34; gl_FragColor = vec4(uA*halo, halo); return; }
  float z = sqrt(max(0.0, 1.0 - (r/edge)*(r/edge)));
  vec3 n = normalize(vec3(uv/edge, z));
  float flow = noise(n*1.9 + vec3(0.0, uTime*0.35, uTime*0.2));
  float band = 0.5 + 0.5*sin(n.y*3.0 + flow*4.0 + uTime*0.6);
  vec3 base = mix(uA, uB, band);
  float rim = pow(1.0 - z, 2.2);
  vec3 light = normalize(vec3(-0.5, 0.7, 0.6));
  float spec = pow(max(dot(n, normalize(light + vec3(0.0,0.0,1.0))), 0.0), 40.0);
  vec3 colour = base*(0.14 + 0.5*pow(z,1.6) + 0.28*max(dot(n,light),0.0)) + mix(uB, vec3(1.0), 0.4)*rim*1.1 + vec3(spec*0.6);
  gl_FragColor = vec4(colour, 1.0);
}`;

function setup(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  return { size: at("uSize"), time: at("uTime"), amp: at("uAmp"), a: at("uA"), b: at("uB") };
}

/** A theme colour as the three numbers a shader wants. */
function tokenRgb(host: HTMLElement, colour: string): [number, number, number] {
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const span = document.createElement("span");
  span.style.color = colour;
  host.append(span);
  const computed = getComputedStyle(span).color;
  span.remove();
  if (!probe) return [0.3, 0.6, 1];
  probe.fillStyle = computed;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

export default function SaltOrb({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const gl = node.getContext("webgl", { premultipliedAlpha: true, antialias: true });
    const uniforms = gl && setup(gl);
    if (!gl || !uniforms) {
      const report = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(report);
    }
    const host = node.parentElement!;
    gl.uniform3f(uniforms.a, ...tokenRgb(host, "var(--color-accent)"));
    gl.uniform3f(uniforms.b, ...tokenRgb(host, mix("var(--color-accent)", 35, "var(--color-success)")));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let time = 2.4;
    let amp = 0.1;
    let last = 0;
    let visible = true;
    const draw = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(node.clientWidth * scale);
      const height = Math.round(node.clientHeight * scale);
      if (node.width !== width || node.height !== height) {
        node.width = width;
        node.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(uniforms.size, width, height);
      gl.uniform1f(uniforms.time, time);
      gl.uniform1f(uniforms.amp, amp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      // It stirs more while something is playing.
      const playing = usePlayer.getState().playing;
      time += dt * (playing ? 1.3 : 0.45);
      amp += ((playing ? 0.2 : 0.1) - amp) * dt * 2;
      draw();
      frame = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!visible) return;
      if (still.matches) draw();
      else frame = requestAnimationFrame(loop);
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    seen.observe(node);
    still.addEventListener("change", restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      still.removeEventListener("change", restart);
    };
  }, []);

  return (
    <div aria-hidden className={cx("pointer-events-none", className)}>
      {failed ? (
        <div className="h-full w-full scale-75 rounded-full" style={{ backgroundImage: `radial-gradient(circle at 35% 30%, ${mix("white", 55)}, transparent 32%), radial-gradient(circle, var(--color-accent), ${mix("var(--color-accent)", 25, "var(--color-surface)")})` }} />
      ) : (
        <canvas ref={canvas} data-testid="salt-orb" className="h-full w-full" />
      )}
    </div>
  );
}
