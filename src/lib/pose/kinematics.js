// Cinemática direta da figura de pose: converte os ângulos do YAML em pontos 2D no viewBox único (240 × 240).
// Mesma estatura (H = 148) e mesmas proporções humanas em todas as figuras para comparação lado a lado.

export const VIEWBOX = 240
export const FIGURE_HEIGHT = 148
export const DEFAULT_GROUND = 0.88

const H = FIGURE_HEIGHT
const RAD = Math.PI / 180

// Proporções antropométricas atléticas (Drillis & Contini ajustadas para calistenia, soma vertical = 1.000 H).
export const SEGMENTS = Object.freeze({
  footHeight: 0.046 * H,
  footHeel: 0.042 * H,
  footFore: 0.116 * H,
  shin: 0.242 * H,
  thigh: 0.246 * H,
  lowerSpine: 0.14 * H,
  upperSpine: 0.15 * H,
  neck: 0.056 * H,
  headOffset: 0.062 * H,
  headRy: 0.074 * H,
  headRx: 0.062 * H,
  upperArm: 0.184 * H,
  forearm: 0.158 * H,
  handLen: 0.12 * H,
  handPalmDepth: 0.036 * H,
})

export function vec(deg, len, dir) {
  const r = deg * RAD
  return { x: Math.sin(r) * len * dir, y: -Math.cos(r) * len }
}

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y })
const shift = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy })

function pairOf(value, facing) {
  if (typeof value === 'number') return { near: value, far: value }
  // Atleta olhando para a direita: lado direito fica na frente (near), esquerdo atrás (far).
  return facing === 'left'
    ? { near: value.left, far: value.right }
    : { near: value.right, far: value.left }
}

function hasSideContact(contact, side, facing, allKey, leftKey, rightKey) {
  if (contact.includes(allKey)) return true
  const isLeft = (facing === 'left' && side === 'near') || (facing === 'right' && side === 'far')
  return contact.includes(isLeft ? leftKey : rightKey)
}

function isHandBarProp(prop) {
  return (prop.type === 'barra' && prop.support !== 'elastico')
    || (prop.type === 'paralelas' && prop.mode !== 'rack')
    || prop.type === 'argolas'
    || prop.type === 'barra-baixa'
    || prop.type === 'paralelas-baixas'
    || prop.type === 'poste'
}

const FRONT_SHOULDER_HALF_W = 11.2
const FRONT_HIP_HALF_W = 6.2

function jointOfSide(value, sideKey) {
  if (typeof value === 'number') return value
  return value[sideKey]
}

function buildFrontSide(sideKey, sideSign, joints, base, facing, dir, contact, props) {
  const shoulderAng = jointOfSide(joints.shoulder, sideKey)
  const elbowAng = jointOfSide(joints.elbow, sideKey)
  const wristAng = jointOfSide(joints.wrist, sideKey)
  const hipAng = jointOfSide(joints.hip, sideKey)
  const kneeAng = jointOfSide(joints.knee, sideKey)
  const ankleAng = jointOfSide(joints.ankle, sideKey)

  const shoulder = add(base.shoulder, vec(base.upperTrunkAngle + 90 * sideSign, FRONT_SHOULDER_HALF_W, dir))
  const upperArmAngle = base.upperTrunkAngle + 180 - sideSign * shoulderAng
  const elbow = add(shoulder, vec(upperArmAngle, SEGMENTS.upperArm, dir))
  const forearmAngle = upperArmAngle - sideSign * elbowAng
  const wrist = add(elbow, vec(forearmAngle, SEGMENTS.forearm, dir))
  const handAngle = forearmAngle - sideSign * wristAng
  const handTip = add(wrist, vec(handAngle, SEGMENTS.handLen, dir))
  const sideLabel = sideKey === 'left' ? 'far' : 'near'
  const handMode = resolveHandMode(contact, props, sideLabel, facing)

  const hip = add(base.hip, vec(joints.trunk + 90 * sideSign, FRONT_HIP_HALF_W, dir))
  const thighAngle = joints.trunk + 180 - sideSign * hipAng
  const knee = add(hip, vec(thighAngle, SEGMENTS.thigh, dir))
  const shinAngle = thighAngle + sideSign * kneeAng
  const ankle = add(knee, vec(shinAngle, SEGMENTS.shin, dir))
  const footAngle = shinAngle - sideSign * (60 + ankleAng)
  const soleBase = add(ankle, vec(footAngle + 90 * sideSign, SEGMENTS.footHeight, dir))
  const heel = add(soleBase, vec(footAngle + 180, SEGMENTS.footHeel, dir))
  const toe = add(soleBase, vec(footAngle, SEGMENTS.footFore, dir))
  const footMode = resolveFootMode(contact, props, sideLabel, facing)

  return {
    arm: { side: sideKey, sideSign, shoulder, elbow, wrist, handTip, upperArmAngle, forearmAngle, handAngle, mode: handMode },
    leg: { side: sideKey, sideSign, hip, knee, ankle, heel, toe, thighAngle, shinAngle, footAngle, mode: footMode },
  }
}

function resolveHandMode(contact, props, side, facing) {
  const hasBar = props.some(isHandBarProp)
  const touches = hasSideContact(contact, side, facing, 'maos', 'mao-esq', 'mao-dir')
  if (touches && hasBar) return 'grip'
  if (touches) return 'flat'
  if (contact.includes('antebracos')) return 'flat'
  return 'open'
}

function resolveFootMode(contact, props, side, facing) {
  const hasWall = props.some((p) => p.type === 'parede')
  if (hasWall && contact.includes('calcanhares')) return 'heel-wall'
  if (hasWall && contact.includes('pontas-pes')) return 'toe-wall'
  if (contact.includes('pontas-pes')) return 'toes'
  if (hasSideContact(contact, side, facing, 'pes', 'pe-esq', 'pe-dir') || contact.includes('calcanhares')) return 'flat'
  return 'pointed'
}

function buildSide(side, joints, base, facing, dir, contact, props) {
  const isFar = side === 'far'
  const shoulderAng = pairOf(joints.shoulder, facing)[side]
  const elbowAng = pairOf(joints.elbow, facing)[side]
  const wristAng = pairOf(joints.wrist, facing)[side]
  const hipAng = pairOf(joints.hip, facing)[side]
  const kneeAng = pairOf(joints.knee, facing)[side]
  const ankleAng = pairOf(joints.ankle, facing)[side]

  // Leve paralaxe de profundidade no lado distante (mantém a silhueta limpa em 48 px e mostra os dois apoios em 480 px).
  const inverted = Math.abs(joints.trunk) > 155
  const armOff = isFar ? { x: (inverted ? 5.6 : 3.0) * dir, y: inverted ? -1.6 : -2.2 } : { x: 0, y: 0 }
  const legOff = isFar ? { x: (inverted ? 2.0 : 2.5) * dir, y: inverted ? -1.0 : -1.9 } : { x: 0, y: 0 }

  const shoulder = add(base.shoulder, armOff)
  const upperArmAngle = base.upperTrunkAngle + 180 - shoulderAng
  const elbow = add(shoulder, vec(upperArmAngle, SEGMENTS.upperArm, dir))
  const forearmAngle = upperArmAngle - elbowAng
  const wrist = add(elbow, vec(forearmAngle, SEGMENTS.forearm, dir))
  const handAngle = forearmAngle - wristAng
  const handTip = add(wrist, vec(handAngle, SEGMENTS.handLen, dir))
  const handMode = resolveHandMode(contact, props, side, facing)

  const hip = add(base.hip, legOff)
  const thighAngle = joints.trunk + 180 - hipAng
  const knee = add(hip, vec(thighAngle, SEGMENTS.thigh, dir))
  const shinAngle = thighAngle + kneeAng
  const ankle = add(knee, vec(shinAngle, SEGMENTS.shin, dir))
  const footAngle = shinAngle - 90 - ankleAng
  const soleBase = add(ankle, vec(footAngle + 90, SEGMENTS.footHeight, dir))
  const heel = add(soleBase, vec(footAngle + 180, SEGMENTS.footHeel, dir))
  const toe = add(soleBase, vec(footAngle, SEGMENTS.footFore, dir))
  const footMode = resolveFootMode(contact, props, side, facing)

  return {
    arm: { side, shoulder, elbow, wrist, handTip, upperArmAngle, forearmAngle, handAngle, mode: handMode },
    leg: { side, hip, knee, ankle, heel, toe, thighAngle, shinAngle, footAngle, mode: footMode },
  }
}

function collectFloorY(skeleton, contact, props) {
  const bench = props.find((p) => p.type === 'banco')
  const wall = props.find((p) => p.type === 'parede')
  const ys = []
  const { near, far, crown, hip, midSpine, facing } = skeleton

  const addHands = () => {
    for (const side of ['near', 'far']) {
      if (!hasSideContact(contact, side, facing, 'maos', 'mao-esq', 'mao-dir')) continue
      const arm = skeleton[side].arm
      // Lado próximo determina a linha exata do chão; o lado distante fica levemente recuado em perspectiva.
      if (side === 'near' || !hasSideContact(contact, 'near', facing, 'maos', 'mao-esq', 'mao-dir')) {
        ys.push(arm.wrist.y + SEGMENTS.handPalmDepth)
      }
    }
  }

  const addFeet = () => {
    for (const side of ['near', 'far']) {
      const touches = hasSideContact(contact, side, facing, 'pes', 'pe-esq', 'pe-dir')
        || contact.includes('calcanhares')
        || contact.includes('pontas-pes')
      if (!touches) continue
      const leg = skeleton[side].leg
      if (side === 'near' || !hasSideContact(contact, 'near', facing, 'pes', 'pe-esq', 'pe-dir')) {
        if (contact.includes('pontas-pes') && !contact.includes('pes') && !contact.includes('calcanhares')) {
          ys.push(leg.toe.y + 1.2)
        } else {
          ys.push(Math.max(leg.heel.y, leg.toe.y))
        }
      }
    }
  }

  const hasElevatedHands = props.some((p) => p.type === 'barra-baixa' || p.type === 'paralelas-baixas' || p.type === 'argolas' || p.type === 'poste')
  if (bench?.support !== 'maos' && !hasElevatedHands) addHands()
  if (contact.includes('antebracos')) {
    ys.push(Math.max(near.arm.elbow.y + 4.6, near.arm.wrist.y + 3.4))
  }
  if (contact.includes('cabeca')) {
    ys.push(crown.y)
  }
  if (contact.includes('lombar')) {
    ys.push(Math.max(hip.y + 8.4, midSpine.y + 6.8))
  }
  if (!wall && bench?.support !== 'pes') addFeet()

  if (!ys.length) {
    // Reserva segura: ponto mais baixo de toda a silhueta.
    ys.push(
      near.arm.wrist.y + 3,
      near.leg.heel.y,
      near.leg.toe.y,
      far.leg.heel.y,
      far.leg.toe.y,
      crown.y,
    )
  }
  return Math.max(...ys)
}

function figureBoundsX(s) {
  const xs = [
    s.hip.x - 8, s.hip.x + 8,
    s.midSpine.x - 7, s.midSpine.x + 7,
    s.shoulder.x - 7, s.shoulder.x + 7,
    s.headCenter.x - SEGMENTS.headRx - 1, s.headCenter.x + SEGMENTS.headRx + 1,
    s.near.arm.elbow.x - 4, s.near.arm.elbow.x + 4,
    s.near.arm.wrist.x - 3, s.near.arm.wrist.x + 3,
    s.near.arm.handTip.x - 2, s.near.arm.handTip.x + 2,
    s.far.arm.elbow.x - 4, s.far.arm.elbow.x + 4,
    s.far.arm.wrist.x - 3, s.far.arm.wrist.x + 3,
    s.far.arm.handTip.x - 2, s.far.arm.handTip.x + 2,
    s.near.leg.knee.x - 5, s.near.leg.knee.x + 5,
    s.near.leg.ankle.x - 4, s.near.leg.ankle.x + 4,
    s.near.leg.heel.x - 2, s.near.leg.heel.x + 2,
    s.near.leg.toe.x - 2, s.near.leg.toe.x + 2,
    s.far.leg.knee.x - 5, s.far.leg.knee.x + 5,
    s.far.leg.ankle.x - 4, s.far.leg.ankle.x + 4,
    s.far.leg.heel.x - 2, s.far.leg.heel.x + 2,
    s.far.leg.toe.x - 2, s.far.leg.toe.x + 2,
  ]
  return { minX: Math.min(...xs), maxX: Math.max(...xs) }
}

function figureBoundsY(s) {
  const ys = [
    s.hip.y - 9, s.hip.y + 9,
    s.shoulder.y - 11, s.shoulder.y + 11,
    s.headCenter.y - SEGMENTS.headRy - 1, s.headCenter.y + SEGMENTS.headRy + 1,
    s.near.arm.elbow.y - 4, s.near.arm.elbow.y + 4,
    s.near.arm.wrist.y - 5, s.near.arm.wrist.y + 5,
    s.far.arm.elbow.y - 4, s.far.arm.elbow.y + 4,
    s.far.arm.wrist.y - 5, s.far.arm.wrist.y + 5,
    s.near.leg.knee.y - 5, s.near.leg.knee.y + 5,
    s.near.leg.ankle.y - 4, s.near.leg.ankle.y + 4,
    s.near.leg.toe.y - 2, s.near.leg.toe.y + 2,
    s.far.leg.knee.y - 5, s.far.leg.knee.y + 5,
    s.far.leg.ankle.y - 4, s.far.leg.ankle.y + 4,
    s.far.leg.toe.y - 2, s.far.leg.toe.y + 2,
  ]
  return { minY: Math.min(...ys), maxY: Math.max(...ys) }
}

function shiftSkeleton(s, dx, dy) {
  const m = (p) => shift(p, dx, dy)
  const mapArm = (a) => ({ ...a, shoulder: m(a.shoulder), elbow: m(a.elbow), wrist: m(a.wrist), handTip: m(a.handTip) })
  const mapLeg = (l) => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle), heel: m(l.heel), toe: m(l.toe) })
  return {
    ...s,
    hip: m(s.hip),
    midSpine: m(s.midSpine),
    shoulder: m(s.shoulder),
    neckBase: m(s.neckBase),
    headCenter: m(s.headCenter),
    crown: m(s.crown),
    near: { arm: mapArm(s.near.arm), leg: mapLeg(s.near.leg) },
    far: { arm: mapArm(s.far.arm), leg: mapLeg(s.far.leg) },
  }
}

function resolveProps(props, skeleton, groundY, contact) {
  const resolved = []
  const barProp = props.find((p) => p.type === 'barra')
  const parProp = props.find((p) => p.type === 'paralelas')
  let resolvedRack = null

  for (const prop of props) {
    if (prop.type === 'chao') {
      resolved.push({ type: 'chao', y: groundY, x1: 20, x2: VIEWBOX - 20 })
    } else if (prop.type === 'parede') {
      const side = prop.side ?? 'right'
      let x
      if (prop.x !== undefined) {
        x = prop.x * VIEWBOX
      } else {
        // Encosta a parede diretamente nos calcanhares ou pontas dos pés conforme o apoio.
        const targets = contact.includes('calcanhares')
          ? [skeleton.near.leg.heel.x, skeleton.far.leg.heel.x]
          : contact.includes('pontas-pes')
            ? [skeleton.near.leg.toe.x, skeleton.far.leg.toe.x]
            : [skeleton.near.leg.heel.x, skeleton.near.leg.toe.x]
        x = side === 'right' ? Math.max(...targets) + 1.2 : Math.min(...targets) - 1.2
      }
      resolved.push({ type: 'parede', side, x, y1: 18, y2: groundY })
    } else if (prop.type === 'banco') {
      const width = (prop.width ?? 0.24) * VIEWBOX
      let topY
      let cx
      if (prop.support === 'maos') {
        topY = skeleton.near.arm.wrist.y + SEGMENTS.handPalmDepth
        cx = skeleton.near.arm.wrist.x + (skeleton.near.arm.handTip.x >= skeleton.near.arm.wrist.x ? 6 : -6)
      } else if (prop.support === 'pes') {
        topY = Math.max(skeleton.near.leg.toe.y, skeleton.near.leg.heel.y)
        cx = (skeleton.near.leg.toe.x + skeleton.near.leg.heel.x) / 2
      } else {
        topY = groundY - (prop.height ?? 0.2) * VIEWBOX
        cx = prop.x !== undefined ? prop.x * VIEWBOX : (prop.side === 'left' ? 56 : 184)
      }
      topY = Math.min(topY, groundY - 12)
      const x1 = Math.max(18, Math.min(VIEWBOX - 18 - width, cx - width / 2))
      resolved.push({ type: 'banco', x: x1, y: topY, width, height: groundY - topY, groundY })
    } else if (prop.type === 'barra') {
      const y = (prop.y ?? 0.14) * VIEWBOX
      const width = (prop.width ?? 0.72) * VIEWBOX
      const x1 = (VIEWBOX - width) / 2
      resolved.push({ type: 'barra', y, x1, x2: x1 + width, groundY, support: prop.support ?? 'maos', gripX: skeleton.near.arm.wrist.x })
    } else if (prop.type === 'paralelas') {
      if (prop.mode === 'rack') {
        // Duas barras verticais (estrutura do agachamento) para HSPU aberto em déficit com pés abertos nas barras.
        const clampX = (v) => Math.max(26, Math.min(VIEWBOX - 26, v))
        let xNear
        let xFar
        if (prop.x !== undefined) {
          const cx = prop.x * VIEWBOX
          xNear = clampX(cx - 14)
          xFar = clampX(cx + 18)
        } else {
          const nFoot = (skeleton.near.leg.ankle.x + skeleton.near.leg.toe.x) / 2
          const fFoot = (skeleton.far.leg.ankle.x + skeleton.far.leg.toe.x) / 2
          xNear = clampX(nFoot)
          xFar = clampX(fFoot)
          if (Math.abs(xFar - xNear) < 22) {
            const mid = (xNear + xFar) / 2
            xNear = clampX(mid - 14)
            xFar = clampX(mid + 14)
          }
        }
        const anchorY = Math.max(40, Math.min(groundY - 36, skeleton.hip.y - 16))
        resolvedRack = { type: 'paralelas', mode: 'rack', x1: xNear, x2: xFar, y1: 20, y2: groundY, anchorY }
        resolved.push(resolvedRack)
      } else {
        const y = (prop.y ?? 0.56) * VIEWBOX
        const width = (prop.width ?? 0.62) * VIEWBOX
        const x1 = (VIEWBOX - width) / 2
        resolved.push({ type: 'paralelas', mode: 'horizontais', y, x1, x2: x1 + width, groundY })
      }
    } else if (prop.type === 'elastico') {
      const weight = prop.weight ?? 'medio'
      let target
      if (prop.to === 'pes') target = { x: (skeleton.near.leg.ankle.x + skeleton.near.leg.toe.x) / 2, y: (skeleton.near.leg.heel.y + skeleton.near.leg.toe.y) / 2 + 2 }
      else if (prop.to === 'joelhos') target = { x: skeleton.near.leg.knee.x, y: skeleton.near.leg.knee.y + 4 }
      else target = { x: skeleton.hip.x, y: skeleton.hip.y + 5 }

      if (prop.from === 'paralelas' && parProp?.mode === 'rack' && resolvedRack) {
        resolved.push({
          type: 'elastico',
          mode: 'sling',
          weight,
          from: prop.from,
          to: prop.to,
          x1: resolvedRack.x1,
          x2: resolvedRack.x2,
          y1: resolvedRack.anchorY,
          tx: target.x,
          ty: target.y,
        })
      } else {
        const anchorY = prop.from === 'paralelas'
          ? (parProp?.y ?? 0.56) * VIEWBOX
          : (barProp?.y ?? 0.22) * VIEWBOX
        const anchorX = prop.from === 'barra' && barProp?.support === 'elastico'
          ? target.x
          : skeleton.near.arm.wrist.x
        resolved.push({ type: 'elastico', mode: 'loop', weight, from: prop.from, to: prop.to, x1: anchorX, y1: anchorY, x2: target.x, y2: target.y })
      }
    } else if (prop.type === 'argolas') {
      resolved.push({
        type: 'argolas',
        topY: 14,
        near: { x: skeleton.near.arm.wrist.x, y: skeleton.near.arm.wrist.y },
        far: { x: skeleton.far.arm.wrist.x, y: skeleton.far.arm.wrist.y },
        groundY,
      })
    } else if (prop.type === 'barra-baixa') {
      const nearTouch = hasSideContact(contact, 'near', skeleton.facing, 'maos', 'mao-esq', 'mao-dir')
      const farTouch = hasSideContact(contact, 'far', skeleton.facing, 'maos', 'mao-esq', 'mao-dir')
      const gripArm = nearTouch ? skeleton.near.arm : skeleton.far.arm
      const barY = Math.min(groundY - 16, gripArm.wrist.y)
      const xs = []
      if (nearTouch) xs.push(skeleton.near.arm.wrist.x)
      if (farTouch) xs.push(skeleton.far.arm.wrist.x)
      if (!xs.length) xs.push(skeleton.near.arm.wrist.x)
      const minGripX = Math.min(...xs)
      const maxGripX = Math.max(...xs)
      const span = Math.max((prop.width ?? 0.28) * VIEWBOX, maxGripX - minGripX + 26)
      const cx = (minGripX + maxGripX) / 2
      const x1 = Math.max(18, Math.min(VIEWBOX - 18 - span, cx - span / 2))
      resolved.push({
        type: 'barra-baixa',
        y: barY,
        x1,
        x2: x1 + span,
        gripX: gripArm.wrist.x,
        groundY,
      })
    } else if (prop.type === 'poste') {
      const side = prop.side ?? 'left'
      const x = prop.x !== undefined
        ? prop.x * VIEWBOX
        : (skeleton.near.arm.wrist.x + skeleton.far.arm.wrist.x) / 2
      resolved.push({ type: 'poste', side, x, y1: 14, y2: groundY })
    } else if (prop.type === 'paralelas-baixas') {
      const height = (prop.height ?? 0.11) * VIEWBOX
      const width = (prop.width ?? 0.24) * VIEWBOX
      const topY = Math.min(groundY - 12, Math.max(groundY - height - 2, skeleton.near.arm.wrist.y))
      const cx = skeleton.near.arm.wrist.x
      const x1 = Math.max(18, Math.min(VIEWBOX - 18 - width, cx - width / 2))
      resolved.push({
        type: 'paralelas-baixas',
        y: topY,
        x1,
        x2: x1 + width,
        groundY,
      })
    } else if (prop.type === 'carga') {
      const kind = prop.kind ?? 'anilha'
      const drop = (prop.drop ?? 0.13) * VIEWBOX
      const plateY = Math.min(groundY - 14, skeleton.hip.y + drop)
      resolved.push({
        type: 'carga',
        kind,
        hip: skeleton.hip,
        midSpine: skeleton.midSpine,
        shoulder: skeleton.shoulder,
        trunkAngle: skeleton.trunkAngle,
        upperTrunkAngle: skeleton.upperTrunkAngle,
        dir: skeleton.dir,
        plateX: skeleton.hip.x + skeleton.dir * 2.5,
        plateY,
      })
    }
  }
  return resolved
}

function resolveShadows(skeleton, contact, props, groundY) {
  const hasSuspended = props.some((p) => (p.type === 'barra' && p.support !== 'elastico')
    || (p.type === 'paralelas' && p.mode !== 'rack')
    || p.type === 'argolas'
    || p.type === 'poste')
  if (hasSuspended) return []
  const hasLowSupport = props.some((p) => p.type === 'barra-baixa' || p.type === 'paralelas-baixas')
  const bench = props.find((p) => p.type === 'banco')
  const wall = props.find((p) => p.type === 'parede')
  const shadows = []
  const { near, far, facing } = skeleton

  const addSpan = (xs, y, rxMin = 10) => {
    const min = Math.min(...xs)
    const max = Math.max(...xs)
    shadows.push({ cx: (min + max) / 2, cy: y + 1.6, rx: Math.max(rxMin, (max - min) / 2 + 8), ry: 2.3 })
  }

  if (bench?.support !== 'maos' && !hasLowSupport) {
    const handXs = []
    if (hasSideContact(contact, 'near', facing, 'maos', 'mao-esq', 'mao-dir')) handXs.push(near.arm.wrist.x, near.arm.handTip.x)
    if (hasSideContact(contact, 'far', facing, 'maos', 'mao-esq', 'mao-dir')) handXs.push(far.arm.wrist.x, far.arm.handTip.x)
    if (handXs.length) addSpan(handXs, groundY, 12)
  }
  if (contact.includes('antebracos')) {
    addSpan([near.arm.elbow.x, near.arm.handTip.x], groundY, 16)
  }
  if (contact.includes('cabeca')) {
    addSpan([skeleton.headCenter.x - 6, skeleton.headCenter.x + 6], groundY, 10)
  }
  if (contact.includes('lombar')) {
    addSpan([skeleton.hip.x - 10, skeleton.midSpine.x + 10], groundY, 22)
  }
  if (!wall && bench?.support !== 'pes') {
    const footXs = []
    const nearTouch = hasSideContact(contact, 'near', facing, 'pes', 'pe-esq', 'pe-dir')
      || contact.includes('calcanhares') || contact.includes('pontas-pes')
    const farTouch = hasSideContact(contact, 'far', facing, 'pes', 'pe-esq', 'pe-dir')
      || contact.includes('calcanhares') || contact.includes('pontas-pes')
    if (nearTouch) footXs.push(near.leg.heel.x, near.leg.toe.x)
    if (farTouch) footXs.push(far.leg.heel.x, far.leg.toe.x)
    // Se os pés estiverem muito separados (ex.: afundo), desenha duas sombras discretas.
    if (nearTouch && farTouch && Math.abs(near.leg.ankle.x - far.leg.ankle.x) > 36) {
      addSpan([near.leg.heel.x, near.leg.toe.x], groundY, 11)
      addSpan([far.leg.heel.x, far.leg.toe.x], groundY, 10)
    } else if (footXs.length) {
      addSpan(footXs, groundY, 11)
    }
  }
  return shadows
}

export function solvePose(pose) {
  const view = pose.view ?? 'side'
  const facing = pose.facing ?? 'right'
  const dir = facing === 'left' ? -1 : 1
  const groundY = (pose.ground ?? DEFAULT_GROUND) * VIEWBOX
  const joints = pose.joints
  const contact = pose.contact ?? ['pes']
  const props = pose.props?.length ? pose.props : [{ type: 'chao' }]

  if (view === 'front') {
    const hip = { x: 0, y: 0 }
    const midSpine = add(hip, vec(joints.trunk, SEGMENTS.lowerSpine, dir))
    const upperTrunkAngle = joints.trunk + joints.spine
    const shoulder = add(midSpine, vec(upperTrunkAngle, SEGMENTS.upperSpine, dir))
    const neckAngle = upperTrunkAngle + joints.neck * 0.35
    const headAngle = upperTrunkAngle + joints.neck
    const neckBase = add(shoulder, vec(neckAngle, SEGMENTS.neck * 0.25, dir))
    const skullPivot = add(shoulder, vec(neckAngle, SEGMENTS.neck, dir))
    const headCenter = add(skullPivot, vec(headAngle, SEGMENTS.headOffset, dir))
    const crown = add(headCenter, vec(headAngle, SEGMENTS.headRy, dir))

    const base = { hip, midSpine, shoulder, upperTrunkAngle }
    const near = buildFrontSide('left', 1, joints, base, facing, dir, contact, props)
    const far = buildFrontSide('right', -1, joints, base, facing, dir, contact, props)

    const raw = {
      view: 'front',
      facing,
      dir,
      trunkAngle: joints.trunk,
      upperTrunkAngle,
      headAngle,
      scapula: joints.scapula ?? 0,
      hip,
      midSpine,
      shoulder,
      neckBase,
      headCenter,
      crown,
      near,
      far,
    }

    const boundsY = figureBoundsY(raw)
    const topMargin = 22
    const botLimit = groundY - 16
    const centerTarget = (topMargin + botLimit) / 2
    let dy = centerTarget - (boundsY.minY + boundsY.maxY) / 2
    if (boundsY.maxY + dy > botLimit) dy = botLimit - boundsY.maxY
    if (boundsY.minY + dy < topMargin) dy = topMargin - boundsY.minY

    const boundsX = figureBoundsX(raw)
    const dx = VIEWBOX / 2 - (boundsX.minX + boundsX.maxX) / 2

    const skeleton = shiftSkeleton(raw, dx, dy)
    const resolvedProps = resolveProps(props, skeleton, groundY, contact)
    const shadows = resolveShadows(skeleton, contact, props, groundY)

    return {
      viewBox: VIEWBOX,
      groundY,
      skeleton,
      props: resolvedProps,
      shadows,
    }
  }

  const hip = { x: 0, y: 0 }
  const midSpine = add(hip, vec(joints.trunk, SEGMENTS.lowerSpine, dir))
  const upperTrunkAngle = joints.trunk + joints.spine
  const rawShoulder = add(midSpine, vec(upperTrunkAngle, SEGMENTS.upperSpine, dir))

  // Protração escapular (em prancha/flexão) ou elevação ao longo da coluna (parada/barra), mantendo a cabeça entre os braços.
  const scap = joints.scapula ?? 0
  const shSample = typeof joints.shoulder === 'number' ? joints.shoulder : (joints.shoulder.left + joints.shoulder.right) / 2
  const overhead = shSample > 135
  const inverted = Math.abs(joints.trunk) > 155
  const scapShift = scap !== 0
    ? (overhead
        ? vec(upperTrunkAngle, (scap / 25) * 4.0, dir)
        : add(vec(upperTrunkAngle + 90, (scap / 25) * 4.4, dir), vec(upperTrunkAngle, (scap / 25) * 0.8, dir)))
    : { x: 0, y: 0 }
  const shoulder = add(rawShoulder, scapShift)

  const neckAngle = upperTrunkAngle + joints.neck * 0.3
  const headAngle = upperTrunkAngle + joints.neck
  // A coluna cervical nasce dentro da linha do ombro/clavícula (nunca fora do contorno do peito);
  // com braços acima da cabeça, o rosto projeta-se ligeiramente à frente do braço olhando para o chão.
  const gazeShift = inverted && overhead ? Math.max(0, -joints.neck) * 0.16 : 0
  const neckOrigin = overhead
    ? add(rawShoulder, vec(upperTrunkAngle, (scap / 25) * 0.8, dir))
    : rawShoulder
  const neckBase = add(neckOrigin, add(vec(upperTrunkAngle + 90, overhead ? 1.4 : 0, dir), vec(neckAngle, SEGMENTS.neck * 0.25, dir)))
  const headShift = overhead ? vec(upperTrunkAngle + 90, (inverted ? 4.4 : 2.2) + gazeShift, dir) : { x: 0, y: 0 }
  const skullPivot = add(add(neckOrigin, headShift), vec(neckAngle, SEGMENTS.neck, dir))
  const headCenter = add(skullPivot, vec(headAngle, SEGMENTS.headOffset, dir))
  const crown = add(headCenter, vec(headAngle, SEGMENTS.headRy, dir))

  const base = { hip, midSpine, shoulder, upperTrunkAngle }
  const near = buildSide('near', joints, base, facing, dir, contact, props)
  const far = buildSide('far', joints, base, facing, dir, contact, props)

  const raw = {
    facing,
    dir,
    trunkAngle: joints.trunk,
    upperTrunkAngle,
    headAngle,
    scapula: scap,
    hip,
    midSpine,
    shoulder,
    neckBase,
    headCenter,
    crown,
    near,
    far,
  }

  // Ancoragem vertical a partir do ponto de apoio principal (barra, paralelas, argolas, barra baixa, paralelas baixas, step ou chão).
  const barProp = props.find((p) => p.type === 'barra' && p.support !== 'elastico')
  const parProp = props.find((p) => p.type === 'paralelas' && p.mode !== 'rack')
  const ringsProp = props.find((p) => p.type === 'argolas')
  const lowBarProp = props.find((p) => p.type === 'barra-baixa')
  const lowParProp = props.find((p) => p.type === 'paralelas-baixas')
  const benchFeetProp = props.find((p) => p.type === 'banco' && p.support === 'pes')
  const stepHandProp = props.find((p) => p.type === 'banco' && p.support === 'maos' && p.height !== undefined)
  const hasFootOnFloor = contact.some((c) => ['pes', 'pe-esq', 'pe-dir', 'calcanhares', 'pontas-pes'].includes(c))
  let dy
  if (barProp) {
    const barY = (barProp.y ?? 0.14) * VIEWBOX
    dy = barY - raw.near.arm.wrist.y
  } else if (parProp) {
    const railY = (parProp.y ?? 0.56) * VIEWBOX
    dy = railY - raw.near.arm.wrist.y
  } else if (ringsProp && !hasFootOnFloor) {
    const ringY = (ringsProp.y ?? 0.56) * VIEWBOX
    dy = ringY - raw.near.arm.wrist.y
  } else if (lowBarProp && (lowBarProp.y !== undefined || !hasFootOnFloor || benchFeetProp)) {
    const barY = (lowBarProp.y ?? 0.50) * VIEWBOX
    dy = barY - raw.near.arm.wrist.y
  } else if (lowParProp && !hasFootOnFloor) {
    const topY = groundY - (lowParProp.height ?? 0.11) * VIEWBOX
    dy = topY - raw.near.arm.wrist.y
  } else if (stepHandProp && !hasFootOnFloor) {
    const stepTopY = groundY - stepHandProp.height * VIEWBOX
    dy = stepTopY - (raw.near.arm.wrist.y + SEGMENTS.handPalmDepth)
  } else {
    const maxFloorY = collectFloorY(raw, contact, props)
    dy = groundY - maxFloorY
  }

  // Centralização horizontal equilibrada no quadro 240 × 240 (considerando parede quando houver).
  const bounds = figureBoundsX(raw)
  const wallProp = props.find((p) => p.type === 'parede')
  const wallMargin = wallProp ? (wallProp.side === 'right' ? 14 : -14) : 0
  const dx = VIEWBOX / 2 - (bounds.minX + bounds.maxX) / 2 - wallMargin / 2

  const skeleton = shiftSkeleton(raw, dx, dy)
  const resolvedProps = resolveProps(props, skeleton, groundY, contact)
  const shadows = resolveShadows(skeleton, contact, props, groundY)

  return {
    viewBox: VIEWBOX,
    groundY,
    skeleton,
    props: resolvedProps,
    shadows,
  }
}
