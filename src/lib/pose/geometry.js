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

  const hipAnt = add(hip, scale(antLo, 8.7))
  const hipBase = add(hip, scale(downLo, 9.0))
  const hipPost = add(hip, scale(postLo, 10.2))
  const waistAnt = add(midSpine, scale(antMid, 7.6))
  const waistPost = add(midSpine, scale(postMid, 7.2))
  const chestAnt = add(chest, scale(antHi, 10.2))
  const backPost = add(upperBack, scale(postHi, 9.2 + dome))
  const shAnt = add(shoulder, scale(antHi, 7.8))
  const shTop = add(shoulder, scale(upHi, 7.5))
  const shPost = add(shoulder, scale(postHi, 7.6))

  return [
    `M${pt(hipAnt)}`,
    `Q${pt(waistAnt)} ${pt(chestAnt)}`,
    `Q${pt(add(chestAnt, scale(upHi, 9.0)))} ${pt(shAnt)}`,
    `Q${pt(add(shTop, scale(antHi, 5.0)))} ${pt(shTop)}`,
    `Q${pt(add(shTop, scale(postHi, 4.8)))} ${pt(shPost)}`,
    `Q${pt(add(backPost, scale(upHi, 8.2)))} ${pt(backPost)}`,
    `Q${pt(waistPost)} ${pt(hipPost)}`,
    `Q${pt(add(hipBase, scale(postLo, 6.8)))} ${pt(hipBase)}`,
    `Q${pt(add(hipBase, scale(antLo, 6.0)))} ${pt(hipAnt)}Z`,
  ].join('')
}

// Pescoço + perfil atlético da cabeça (crânio + leve linha de testa e queixo indicando a direção do olhar).
export function headAndNeckPaths(skeleton) {
  const { neckBase, headCenter, headAngle, dir } = skeleton
  const up = vec(headAngle, 1, dir)
  const fwd = vec(headAngle + 90, 1, dir)
  const at = (f, u) => add(headCenter, add(scale(fwd, f), scale(up, u)))

  const skullBase = at(-0.4, -7.0)
  const neck = limbPath(neckBase, skullBase, 4.9, 4.2, dir)

  const crown = at(-0.4, 11.2)
  const brow = at(8.8, 4.6)
  const jaw = at(8.0, -6.4)
  const throat = at(1.4, -10.0)
  const occiput = at(-7.6, -6.0)
  const back = at(-9.2, 3.8)

  const head = [
    `M${pt(crown)}`,
    `C${pt(at(5.8, 11.0))} ${pt(at(9.6, 8.4))} ${pt(brow)}`,
    `C${pt(at(9.4, 1.0))} ${pt(at(9.4, -3.0))} ${pt(jaw)}`,
    `C${pt(at(6.4, -8.8))} ${pt(at(3.8, -10.0))} ${pt(throat)}`,
    `C${pt(at(-2.6, -10.0))} ${pt(at(-6.0, -8.4))} ${pt(occiput)}`,
    `C${pt(at(-9.6, -2.8))} ${pt(at(-9.8, 1.0))} ${pt(back)}`,
    `C${pt(at(-8.2, 8.6))} ${pt(at(-5.0, 11.2))} ${pt(crown)}Z`,
  ].join('')

  return { neck, head }
}

// Mão legível: espalmada no chão/banco (palma cheia + dedos estendidos), fechada na barra/paralelas ou aberta no ar.
export function handPath(arm, dir, groundY) {
  const { wrist, handTip, forearmAngle, handAngle, mode, side } = arm
  if (mode === 'grip') {
    const u = vec(handAngle, 1, dir)
    const center = add(wrist, scale(u, 2.0))
    const r = 4.6
    const sweep = dir > 0 ? 1 : 0
    return `M${r1(center.x - r)} ${r1(center.y)}a${r} ${r} 0 1 ${sweep} ${r1(r * 2)} 0a${r} ${r} 0 1 ${sweep} ${r1(-r * 2)} 0Z`
  }

  if (mode === 'flat') {
    const fDir = handTip.x >= wrist.x ? 1 : -1
    const baseY = wrist.y + SEGMENTS.handPalmDepth
    const nearGround = Math.abs(baseY - groundY) < 8
    // Mão distante recua levemente na perspectiva do plano do chão, deixando os dois apoios legíveis.
    const palmY = nearGround ? (side === 'far' ? groundY - 1.1 : groundY) : baseY
    const flatForearm = Math.abs(Math.sin((forearmAngle * Math.PI) / 180)) > 0.85

    if (flatForearm) {
      // Antebraço no chão (prancha): palma e dedos alongando rente ao piso a partir do punho horizontal.
      const heelX = wrist.x - fDir * 2.2
      const tipX = wrist.x + fDir * 15.2
      const topY = palmY - 4.0
      return [
        `M${r1(heelX)} ${r1(palmY)}`,
        `Q${r1(wrist.x)} ${r1(topY - 0.6)} ${r1(wrist.x + fDir * 6.5)} ${r1(topY + 0.4)}`,
        `Q${r1(wrist.x + fDir * 11.4)} ${r1(palmY - 2.6)} ${r1(tipX)} ${r1(palmY - 1.9)}`,
        `Q${r1(tipX + fDir * 1.4)} ${r1(palmY - 0.8)} ${r1(tipX - fDir * 0.4)} ${r1(palmY)}`,
        `L${r1(heelX)} ${r1(palmY)}Z`,
      ].join('')
    }

    // Mão espalmada sob o punho (parada de mão, flexões, pike, HSPU):
    // base da palma rente ao punho sem salto de calcanhar, curva dorsal nítida e dedos estendidos à frente.
    const wristBackX = wrist.x - fDir * 3.5
    const heelX = wrist.x - fDir * 3.4
    const wristFrontX = wrist.x + fDir * 3.5
    const knuckleX = wrist.x + fDir * 8.6
    const fingerMidX = wrist.x + fDir * 14.2
    const tipX = wrist.x + fDir * 19.6
    const wristJoinY = Math.min(wrist.y - 0.6, palmY - 5.4)
    const archY = palmY - 5.6
    const fingerY = palmY - 2.6
    const tipTopY = palmY - 1.5
    return [
      `M${r1(wristBackX)} ${r1(wristJoinY)}`,
      `L${r1(wristFrontX)} ${r1(wristJoinY - 1.4)}`,
      `C${r1(wristFrontX + fDir * 0.2)} ${r1(archY - 0.3)} ${r1(wristFrontX + fDir * 2.2)} ${r1(archY - 0.2)} ${r1(knuckleX)} ${r1(archY)}`,
      `C${r1(knuckleX + fDir * 2.2)} ${r1(archY + 0.3)} ${r1(knuckleX + fDir * 3.2)} ${r1(fingerY - 0.4)} ${r1(fingerMidX)} ${r1(fingerY)}`,
      `L${r1(tipX)} ${r1(tipTopY)}`,
      `Q${r1(tipX + fDir * 1.4)} ${r1(palmY - 0.6)} ${r1(tipX - fDir * 0.3)} ${r1(palmY)}`,
      `L${r1(heelX + fDir * 0.9)} ${r1(palmY)}`,
      `Q${r1(heelX - fDir * 0.2)} ${r1(palmY - 0.6)} ${r1(wristBackX)} ${r1(wristJoinY)}Z`,
    ].join('')
  }

  return limbPath(wrist, handTip, 3.0, 1.7, dir, { ant: 0.5, post: 0.25 })
}

// Pé legível: plano no chão/banco, apoiado na ponta dos dedos, alongado no ar ou apoiado na parede.
export function footPath(leg, dir, groundY) {
  const { ankle, heel, toe, footAngle, mode } = leg
  const fwd = vec(footAngle, 1, dir)
  const sole = vec(footAngle + 90, 1, dir)
  const up = scale(sole, -1)

  if (mode === 'pointed' || mode === 'toe-wall') {
    // Pé alongado de calistenia/ginástica (linha firme em ponta sem bico quebrado).
    const tip = add(ankle, add(scale(fwd, SEGMENTS.footFore + 1.8), scale(sole, 2.2)))
    return limbPath(ankle, tip, 3.6, 1.6, dir, { ant: 0.8, post: 0.35, tAnt: 0.35 })
  }

  if (mode === 'toes') {
    // Apoio na ponta do pé (flexão, prancha, pike, pé de trás no afundo): tornozelo cheio, calcanhar alto e dedos firmes no chão.
    const floorY = Math.abs(toe.y - groundY) < 12 ? groundY : toe.y + 1.2
    const toeSign = dir
    const ballX = toe.x
    const tipX = ballX + toeSign * 6.8
    const heelBack = add(ankle, add(scale(fwd, -5.2), scale(sole, 1.0)))
    const ankleFront = add(ankle, add(scale(fwd, 3.6), scale(up, 1.4)))
    const archMid = lerp(heelBack, { x: ballX - toeSign * 2.0, y: floorY }, 0.55)
    return [
      `M${pt(heelBack)}`,
      `Q${pt(add(ankle, scale(up, 3.4)))} ${pt(ankleFront)}`,
      `L${r1(ballX + toeSign * 2.2)} ${r1(floorY - 4.0)}`,
      `Q${r1(tipX + toeSign * 1.7)} ${r1(floorY - 2.9)} ${r1(tipX)} ${r1(floorY)}`,
      `L${r1(ballX - toeSign * 2.6)} ${r1(floorY)}`,
      `Q${pt(archMid)} ${pt(heelBack)}Z`,
    ].join('')
  }

  // Pé plano (chão, banco ou calcanhar na parede).
  const instep = add(ankle, add(scale(fwd, 5.6), scale(up, 1.1)))
  const heelTop = add(ankle, scale(fwd, -5.2))
  const toeTop = add(toe, scale(up, 3.2))
  const heelCorner = add(heel, scale(up, 1.6))
  return [
    `M${pt(heelCorner)}`,
    `Q${pt(heelTop)} ${pt(add(ankle, scale(up, 3.0)))}`,
    `Q${pt(instep)} ${pt(toeTop)}`,
    `Q${pt(add(toe, scale(fwd, 2.0)))} ${pt(toe)}`,
    `L${pt(heel)}`,
    `Q${pt(add(heel, scale(fwd, -2.0)))} ${pt(heelCorner)}Z`,
  ].join('')
}

// Agrupa todos os caminhos de um lado (perna ou braço) para pintura uniforme sem emenda de opacidade.
export function sideLimbPaths(sideData, dir, groundY) {
  const { arm, leg } = sideData
  return {
    leg: [
      limbPath(leg.hip, leg.knee, 9.5, 6.0, dir, { ant: 1.8, post: 1.6, tAnt: 0.42, tPost: 0.3 }),
      limbPath(leg.knee, leg.ankle, 5.9, 3.8, dir, { ant: 0.3, post: 2.9, tAnt: 0.45, tPost: 0.32 }),
      footPath(leg, dir, groundY),
    ].join(''),
    arm: [
      limbPath(arm.shoulder, arm.elbow, 7.3, 4.9, dir, { ant: 1.3, post: 1.4, tAnt: 0.42, tPost: 0.36 }),
      limbPath(arm.elbow, arm.wrist, 4.8, 3.6, dir, { ant: 1.0, post: 0.8, tAnt: 0.28, tPost: 0.26 }),
      handPath(arm, dir, groundY),
    ].join(''),
  }
}

// Tronco atlético visto de frente (usado na bandeira): ombros largos, dorsal firme, cintura e pelve.
export function torsoPathFront(skeleton) {
  const { hip, midSpine, shoulder, trunkAngle, upperTrunkAngle, dir } = skeleton
  const midAngle = (trunkAngle + upperTrunkAngle) / 2
  const leftLo = vec(trunkAngle + 90, 1, dir)
  const rightLo = vec(trunkAngle - 90, 1, dir)
  const leftMid = vec(midAngle + 90, 1, dir)
  const rightMid = vec(midAngle - 90, 1, dir)
  const leftHi = vec(upperTrunkAngle + 90, 1, dir)
  const rightHi = vec(upperTrunkAngle - 90, 1, dir)
  const downLo = vec(trunkAngle + 180, 1, dir)
  const upHi = vec(upperTrunkAngle, 1, dir)

  const rib = lerp(midSpine, shoulder, 0.56)
  const hipL = add(hip, scale(leftLo, 11.4))
  const hipR = add(hip, scale(rightLo, 11.4))
  const hipBase = add(hip, scale(downLo, 9.2))
  const waistL = add(midSpine, scale(leftMid, 9.4))
  const waistR = add(midSpine, scale(rightMid, 9.4))
  const ribL = add(rib, scale(leftHi, 12.6))
  const ribR = add(rib, scale(rightHi, 12.6))
  const shL = add(shoulder, add(scale(leftHi, 14.2), scale(upHi, 2.2)))
  const shR = add(shoulder, add(scale(rightHi, 14.2), scale(upHi, 2.2)))
  const trapL = add(shoulder, add(scale(leftHi, 6.2), scale(upHi, 7.6)))
  const trapR = add(shoulder, add(scale(rightHi, 6.2), scale(upHi, 7.6)))

  return [
    `M${pt(hipL)}`,
    `Q${pt(waistL)} ${pt(ribL)}`,
    `Q${pt(add(ribL, scale(upHi, 8.2)))} ${pt(shL)}`,
    `Q${pt(add(shL, scale(upHi, 5.4)))} ${pt(trapL)}`,
    `L${pt(trapR)}`,
    `Q${pt(add(shR, scale(upHi, 5.4)))} ${pt(shR)}`,
    `Q${pt(add(ribR, scale(upHi, 8.2)))} ${pt(ribR)}`,
    `Q${pt(waistR)} ${pt(hipR)}`,
    `Q${pt(add(hipBase, scale(rightLo, 7.2)))} ${pt(hipBase)}`,
    `Q${pt(add(hipBase, scale(leftLo, 7.2)))} ${pt(hipL)}Z`,
  ].join('')
}

// Pescoço e cabeça oval atlética vista de frente (bandeira).
export function headAndNeckPathsFront(skeleton) {
  const { neckBase, headCenter, headAngle, dir } = skeleton
  const up = vec(headAngle, 1, dir)
  const lat = vec(headAngle + 90, 1, dir)
  const at = (l, u) => add(headCenter, add(scale(lat, l), scale(up, u)))

  const skullBase = at(0, -7.2)
  const neck = limbPath(neckBase, skullBase, 5.0, 4.3, dir)

  const crown = at(0, 11.2)
  const templeL = at(8.2, 4.0)
  const jawL = at(6.8, -5.8)
  const chin = at(0, -10.4)
  const jawR = at(-6.8, -5.8)
  const templeR = at(-8.2, 4.0)

  const head = [
    `M${pt(crown)}`,
    `C${pt(at(5.6, 11.2))} ${pt(at(8.6, 8.4))} ${pt(templeL)}`,
    `C${pt(at(8.4, -0.4))} ${pt(at(7.8, -3.4))} ${pt(jawL)}`,
    `C${pt(at(5.0, -9.0))} ${pt(at(2.8, -10.4))} ${pt(chin)}`,
    `C${pt(at(-2.8, -10.4))} ${pt(at(-5.0, -9.0))} ${pt(jawR)}`,
    `C${pt(at(-7.8, -3.4))} ${pt(at(-8.4, -0.4))} ${pt(templeR)}`,
    `C${pt(at(-8.6, 8.4))} ${pt(at(-5.6, 11.2))} ${pt(crown)}Z`,
  ].join('')

  return { neck, head }
}

// Membros no plano frontal (espessuras calibradas para leitura limpa de duas pernas e dois braços na bandeira).
export function frontLimbPaths(sideData, dir, groundY) {
  const { arm, leg } = sideData
  const legSign = dir * (leg.sideSign ?? 1)
  const armSign = dir * (arm.sideSign ?? 1)
  const footTip = add(leg.ankle, vec(leg.footAngle, SEGMENTS.footFore + 1.4, dir))
  const hSweep = armSign > 0 ? 1 : 0
  const hand = arm.mode === 'grip'
    ? `M${r1(arm.wrist.x - 4.7)} ${r1(arm.wrist.y)}a4.7 4.7 0 1 ${hSweep} 9.4 0a4.7 4.7 0 1 ${hSweep} -9.4 0Z`
    : handPath(arm, dir, groundY)
  return {
    leg: [
      limbPath(leg.hip, leg.knee, 6.8, 4.9, legSign, { ant: 1.0, post: 0.7, tAnt: 0.4, tPost: 0.35 }),
      limbPath(leg.knee, leg.ankle, 4.8, 3.3, legSign, { ant: 0.9, post: 0.8, tAnt: 0.35, tPost: 0.35 }),
      limbPath(leg.ankle, footTip, 3.2, 1.5, legSign, { ant: 0.4, post: 0.4, tAnt: 0.4, tPost: 0.4 }),
    ].join(''),
    arm: [
      limbPath(arm.shoulder, arm.elbow, 6.2, 4.5, armSign, { ant: 0.9, post: 0.8, tAnt: 0.4, tPost: 0.35 }),
      limbPath(arm.elbow, arm.wrist, 4.4, 3.3, armSign, { ant: 0.7, post: 0.6, tAnt: 0.3, tPost: 0.3 }),
      hand,
    ].join(''),
  }
}
