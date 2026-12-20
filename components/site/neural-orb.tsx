'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

type Point = { x: number; y: number; z: number }
type Pulse = { edge: number; t: number; speed: number }

const POINT_COUNT = 180
const NEIGHBOR_DISTANCE = 0.36
const INK = [65, 64, 56]
const STONE = [168, 166, 155]
const ORANGE = [245, 78, 0]

function fibonacciSphere(n: number): Point[] {
  const pts: Point[] = []
  const phi = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const theta = phi * i
    pts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r })
  }
  return pts
}

export function NeuralOrb({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const points = fibonacciSphere(POINT_COUNT)
    const edges: [number, number][] = []
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i]
        const b = points[j]
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
        if (d < NEIGHBOR_DISTANCE) edges.push([i, j])
      }
    }
    const pulses: Pulse[] = Array.from({ length: 14 }, () => ({
      edge: Math.floor(Math.random() * edges.length),
      t: Math.random(),
      speed: 0.006 + Math.random() * 0.01,
    }))

    let width = 0
    let height = 0
    let frame = 0
    let rotY = 0.4
    let rotX = -0.35
    let pointerX = 0
    let pointerY = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const onPointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2
    }
    window.addEventListener('pointermove', onPointer)

    const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const radius = Math.min(width, height) * 0.4
      const cx = width / 2
      const cy = height / 2

      const targetX = -0.35 + pointerY * 0.15
      rotX += (targetX - rotX) * 0.04
      const cosY = Math.cos(rotY + pointerX * 0.25)
      const sinY = Math.sin(rotY + pointerX * 0.25)
      const cosX = Math.cos(rotX)
      const sinX = Math.sin(rotX)

      const projected = points.map((p) => {
        const x1 = p.x * cosY - p.z * sinY
        const z1 = p.x * sinY + p.z * cosY
        const y1 = p.y * cosX - z1 * sinX
        const z2 = p.y * sinX + z1 * cosX
        const scale = 1 / (1.9 - z2 * 0.55)
        return { x: cx + x1 * radius * scale * 1.35, y: cy + y1 * radius * scale * 1.35, z: z2 }
      })

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.3)
      glow.addColorStop(0, rgba(STONE, 0.2))
      glow.addColorStop(0.6, rgba(STONE, 0.06))
      glow.addColorStop(1, rgba(STONE, 0))
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, width, height)

      ctx.lineWidth = 0.8
      for (const [i, j] of edges) {
        const a = projected[i]
        const b = projected[j]
        const depth = (a.z + b.z + 2) / 4
        ctx.strokeStyle = rgba(STONE, 0.06 + depth * 0.25)
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }

      for (const p of projected) {
        const depth = (p.z + 1) / 2
        ctx.fillStyle = rgba(depth > 0.55 ? STONE : INK, 0.3 + depth * 0.6)
        ctx.beginPath()
        ctx.arc(p.x, p.y, 0.8 + depth * 1.9, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const pulse of pulses) {
        const [i, j] = edges[pulse.edge]
        const a = projected[i]
        const b = projected[j]
        const x = a.x + (b.x - a.x) * pulse.t
        const y = a.y + (b.y - a.y) * pulse.t
        const depth = ((a.z + b.z) / 2 + 1) / 2
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9)
        g.addColorStop(0, rgba(ORANGE, 0.95 * depth + 0.05))
        g.addColorStop(1, rgba(ORANGE, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, 9, 0, Math.PI * 2)
        ctx.fill()

        pulse.t += pulse.speed
        if (pulse.t >= 1) {
          const next = edges.findIndex(([s], idx) => s === j && idx !== pulse.edge)
          pulse.edge = next >= 0 && Math.random() > 0.25 ? next : Math.floor(Math.random() * edges.length)
          pulse.t = 0
        }
      }

      rotY += 0.0022
      if (!reduceMotion) frame = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      window.removeEventListener('pointermove', onPointer)
    }
  }, [])

  return <canvas ref={canvasRef} className={cn('size-full', className)} aria-hidden="true" />
}
