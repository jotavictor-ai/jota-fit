// Geometria anatômica em SVG: segmentos afunilados com contorno orgânico, tronco volumétrico,
// perfil de cabeça, mãos (espalmada, pegada, aberta), pés (plano, pontas, alongado) e aparelhos.
// Coordenadas arredondadas em 1 casa decimal para SVGs determinísticos e leves (< 4 kB).

import { SEGMENTS, vec } from './kinematics.js'

export const r1 = (n) => Math.round(n * 10) / 10
const pt = (p) => `${r1(p.x)} ${r1(p.y)}`
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y })
const scale = (v, s) => ({ x: v.x * s, y: v.y * s })
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Cápsula anatômica contínua entre duas articulações A(r1) e B(r2) com tangência exata nas pontas
// redondas (zero quebra em qualquer dobra) e leve curvatura muscular opcional nos lados anterior/posterior.
export function limbPath(a, b, radA, radB, dir, { ant = 0, post = 0, tAnt = 0.4, tPost = 0.35 } = {}) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 0.5) {
    const r = Math.max(radA, radB)
    return `M${r1(a.x - r)} ${r1(a.y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(r * 2)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-r * 2)} 0Z`
  }

  const u = { x: dx / len, y: dy / len }
  // Normal anterior do membro (quadríceps/bíceps/canela); ver prova em kinematics.js.
  const nAnt = { x: u.y * dir, y: -u.x * dir }
  const nPost = { x: -nAnt.x, y: -nAnt.y }

  const sinA = clamp((radA - radB) / len, -0.88, 0.88)
  const cosA = Math.sqrt(1 - sinA * sinA)

  const dirAnt = { x: nAnt.x * cosA + u.x * sinA, y: nAnt.y * cosA + u.y * sinA }
  const dirPost = { x: nPost.x * cosA + u.x * sinA, y: nPost.y * cosA + u.y * sinA }

  const aAnt = add(a, scale(dirAnt, radA))
  const bAnt = add(b, scale(dirAnt, radB))
  const aPost = add(a, scale(dirPost, radA))
  const bPost = add(b, scale(dirPost, radB))

  const sweep = dir > 0 ? 1 : 0
  const largeB = radB - radA > 0.05 ? 1 : 0
  const largeA = radA - radB > 0.05 ? 1 : 0

  const sideAnt = Math.abs(ant) > 0.05
    ? `Q${pt(add(lerp(aAnt, bAnt, tAnt), scale(nAnt, ant)))} ${pt(bAnt)}`
    : `L${pt(bAnt)}`
  const sidePost = Math.abs(post) > 0.05
    ? `Q${pt(add(lerp(bPost, aPost, 1 - tPost), scale(nPost, post)))} ${pt(aPost)}`
    : `L${pt(aPost)}`

  return `M${pt(aAnt)}${sideAnt}A${r1(radB)} ${r1(radB)} 0 ${largeB} ${sweep} ${pt(bPost)}${sidePost}A${r1(radA)} ${r1(radA)} 0 ${largeA} ${sweep} ${pt(aAnt)}Z`
}

// Tronco atlético de lado: pelve/glúteo -> cintura firme -> caixa torácica/peito -> ombro.
export function torsoPath(skeleton) {
  const { hip, midSpine, shoulder, trunkAngle, upperTrunkAngle, scapula, dir } = skeleton
  const midAngle = (trunkAngle + upperTrunkAngle) / 2
  const antLo = vec(trunkAngle + 90, 1, dir)
  const postLo = vec(trunkAngle - 90, 1, dir)
  const antMid = vec(midAngle + 90, 1, dir)
  const postMid = vec(midAngle - 90, 1, dir)
  const antHi = vec(upperTrunkAngle + 90, 1, dir)
  const postHi = vec(upperTrunkAngle - 90, 1, dir)
  const downLo = vec(trunkAngle + 180, 1, dir)
  const upHi = vec(upperTrunkAngle, 1, dir)

  const chest = lerp(midSpine, shoulder, 0.56)
  const upperBack = lerp(midSpine, shoulder, 0.52)
  const dome = Math.max(0, scapula) * 0.14

  const hipAnt = add(hip, scale(antLo, 6.4))
  const hipBase = add(hip, scale(downLo, 7.6))
  const hipPost = add(hip, scale(postLo, 8.2))
  const waistAnt = add(midSpine, scale(antMid, 5.7))
  const waistPost = add(midSpine, scale(postMid, 5.4))
  const chestAnt = add(chest, scale(antHi, 8.3))
  const backPost = add(upperBack, scale(postHi, 7.2 + dome))
  const shAnt = add(shoulder, scale(antHi, 5.6))
  const shTop = add(shoulder, scale(upHi, 5.8))
  const shPost = add(shoulder, scale(postHi, 5.6))

  return [
    `M${pt(hipAnt)}`,
    `Q${pt(waistAnt)} ${pt(chestAnt)}`,
    `Q${pt(add(chestAnt, scale(upHi, 7.2)))} ${pt(shAnt)}`,
    `Q${pt(add(shTop, scale(antHi, 3.2)))} ${pt(shTop)}`,
    `Q${pt(add(shTop, scale(postHi, 3.4)))} ${pt(shPost)}`,
    `Q${pt(add(backPost, scale(upHi, 6.8)))} ${pt(backPost)}`,
    `Q${pt(waistPost)} ${pt(hipPost)}`,
    `Q${pt(add(hipBase, scale(postLo, 5.4)))} ${pt(hipBase)}`,
    `Q${pt(add(hipBase, scale(antLo, 4.4)))} ${pt(hipAnt)}Z`,
  ].join('')
}

// Pescoço + perfil atlético da cabeça (crânio + leve linha de testa e queixo indicando a direção do olhar).
export function headAndNeckPaths(skeleton) {
  const { neckBase, headCenter, headAngle, dir } = skeleton
  const up = vec(headAngle, 1, dir)
  const fwd = vec(headAngle + 90, 1, dir)
  const at = (f, u) => add(headCenter, add(scale(fwd, f), scale(up, u)))

  const skullBase = at(-0.4, -6.2)
  const neck = limbPath(neckBase, skullBase, 4.0, 3.4, dir)

  const crown = at(-0.4, 9.8)
  const brow = at(7.6, 4.0)
  const jaw = at(7.0, -5.6)
  const throat = at(1.2, -8.8)
  const occiput = at(-6.6, -5.2)
  const back = at(-8.0, 3.4)

  const head = [
    `M${pt(crown)}`,
    `C${pt(at(5.0, 9.6))} ${pt(at(8.4, 7.4))} ${pt(brow)}`,
    `C${pt(at(8.2, 0.8))} ${pt(at(8.2, -2.6))} ${pt(jaw)}`,
    `C${pt(at(5.6, -7.8))} ${pt(at(3.4, -8.8))} ${pt(throat)}`,
    `C${pt(at(-2.2, -8.8))} ${pt(at(-5.2, -7.4))} ${pt(occiput)}`,
    `C${pt(at(-8.4, -2.4))} ${pt(at(-8.6, 0.8))} ${pt(back)}`,
    `C${pt(at(-7.2, 7.6))} ${pt(at(-4.4, 9.8))} ${pt(crown)}Z`,
  ].join('')

  return { neck, head }
}

// Mão legível: espalmada no chão/banco, fechada na barra/paralelas ou aberta no ar.
export function handPath(arm, dir, groundY) {
  const { wrist, handTip, handAngle, mode } = arm
  if (mode === 'grip') {
    const u = vec(handAngle, 1, dir)
    const center = add(wrist, scale(u, 1.8))
    const r = 4.1
    return `M${r1(center.x - r)} ${r1(center.y)}a${r} ${r} 0 1 0 ${r1(r * 2)} 0a${r} ${r} 0 1 0 ${r1(-r * 2)} 0Z`
  }

  if (mode === 'flat') {
    // Mão espalmada: base arredondada no apoio e dedos afinando rente à superfície.
    const fDir = handTip.x >= wrist.x ? 1 : -1
    const palmY = Math.abs(wrist.y + SEGMENTS.handPalmDepth - groundY) < 7 ? groundY : wrist.y + SEGMENTS.handPalmDepth
    const heelX = wrist.x - fDir * 2.8
    const tipX = wrist.x + fDir * 13.8
    const topY = palmY - 3.6
    const midX = wrist.x + fDir * 4.8
    return [
      `M${r1(heelX)} ${r1(palmY)}`,
      `Q${r1(heelX - fDir * 1.4)} ${r1(topY)} ${r1(wrist.x + fDir * 1.2)} ${r1(topY - 0.5)}`,
      `Q${r1(midX)} ${r1(topY + 0.3)} ${r1(tipX)} ${r1(palmY - 1.5)}`,
      `Q${r1(tipX + fDir * 1.1)} ${r1(palmY)} ${r1(tipX - fDir * 0.8)} ${r1(palmY)}`,
      `L${r1(heelX)} ${r1(palmY)}Z`,
    ].join('')
  }

  return limbPath(wrist, handTip, 2.5, 1.4, dir, { ant: 0.4, post: 0.2 })
}

// Pé legível: plano no chão/banco, apoiado na ponta dos dedos, alongado no ar ou apoiado na parede.
export function footPath(leg, dir, groundY) {
  const { ankle, heel, toe, footAngle, mode } = leg
  const fwd = vec(footAngle, 1, dir)
  const sole = vec(footAngle + 90, 1, dir)
  const up = scale(sole, -1)

  if (mode === 'pointed' || mode === 'toe-wall') {
    // Pé alongado de calistenia/ginástica (ponta firme e limpa).
    const tip = add(ankle, add(scale(fwd, SEGMENTS.footFore + 1.5), scale(sole, 2.8)))
    return limbPath(ankle, tip, 2.9, 1.4, dir, { ant: 0.7, post: 0.3, tAnt: 0.35 })
  }

  if (mode === 'toes') {
    // Apoio na ponta do pé (flexão, prancha, pike, pé de trás no afundo): tornozelo cheio, calcanhar alto e dedos firmes no chão.
    const floorY = Math.abs(toe.y - groundY) < 12 ? groundY : toe.y + 1.2
    const toeSign = dir
    const ballX = toe.x
    const tipX = ballX + toeSign * 6.2
    const heelBack = add(ankle, add(scale(fwd, -4.6), scale(sole, 1.0)))
    const ankleFront = add(ankle, add(scale(fwd, 3.2), scale(up, 1.2)))
    const archMid = lerp(heelBack, { x: ballX - toeSign * 1.8, y: floorY }, 0.55)
    return [
      `M${pt(heelBack)}`,
      `Q${pt(add(ankle, scale(up, 3.0)))} ${pt(ankleFront)}`,
      `L${r1(ballX + toeSign * 2.0)} ${r1(floorY - 3.6)}`,
      `Q${r1(tipX + toeSign * 1.6)} ${r1(floorY - 2.6)} ${r1(tipX)} ${r1(floorY)}`,
      `L${r1(ballX - toeSign * 2.4)} ${r1(floorY)}`,
      `Q${pt(archMid)} ${pt(heelBack)}Z`,
    ].join('')
  }

  // Pé plano (chão, banco ou calcanhar na parede).
  const instep = add(ankle, add(scale(fwd, 5.2), scale(up, 0.8)))
  const heelTop = add(ankle, scale(fwd, -4.8))
  const toeTop = add(toe, scale(up, 2.8))
  const heelCorner = add(heel, scale(up, 1.4))
  return [
    `M${pt(heelCorner)}`,
    `Q${pt(heelTop)} ${pt(add(ankle, scale(up, 2.4)))}`,
    `Q${pt(instep)} ${pt(toeTop)}`,
    `Q${pt(add(toe, scale(fwd, 1.8)))} ${pt(toe)}`,
    `L${pt(heel)}`,
    `Q${pt(add(heel, scale(fwd, -1.8)))} ${pt(heelCorner)}Z`,
  ].join('')
}

// Agrupa todos os caminhos de um lado (perna ou braço) para pintura uniforme sem emenda de opacidade.
export function sideLimbPaths(sideData, dir, groundY) {
  const { arm, leg } = sideData
  return {
    leg: [
      limbPath(leg.hip, leg.knee, 7.8, 4.8, dir, { ant: 1.5, post: 1.4, tAnt: 0.42, tPost: 0.3 }),
      limbPath(leg.knee, leg.ankle, 4.7, 2.8, dir, { ant: 0.2, post: 2.4, tAnt: 0.45, tPost: 0.32 }),
      footPath(leg, dir, groundY),
    ].join(''),
    arm: [
      limbPath(arm.shoulder, arm.elbow, 5.8, 3.8, dir, { ant: 1.0, post: 1.1, tAnt: 0.42, tPost: 0.36 }),
      limbPath(arm.elbow, arm.wrist, 3.7, 2.5, dir, { ant: 0.8, post: 0.6, tAnt: 0.28, tPost: 0.26 }),
      handPath(arm, dir, groundY),
    ].join(''),
  }
}
