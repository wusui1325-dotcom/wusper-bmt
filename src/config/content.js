// Rich game content: 3 Championship Arenas, 4 Named Rivals, 3 Pro Rackets, 3 Training Drills

export const ARENAS = Object.freeze([
  {
    id: 'emerald',
    name: '皇室翡翠館',
    subtitle: 'ALL ENGLAND GRAND',
    badge: '經典大滿貫',
    bgHex: 0x0c131d,
    fogNear: 28,
    fogFar: 66,
    courtCenter: '#137a57',
    courtEdge: '#0b4e38',
    apronHex: '#8d643d',
    apronBase: 0x9c7246,
    wallHex: 0x131d2b,
    standHex: 0x1a2536,
    ceilingHex: 0x0b121c,
    accentHex: '#10b981',
    accentNum: 0x10b981,
    secondaryHex: '#f59e0b',
    secondaryNum: 0xf59e0b,
    boardBg: '#091421',
    keyLightColor: 0xfff7e8,
    keyLightInt: 2.35,
    rimLightColor: 0xc2e2ff,
    rimLightInt: 0.95,
    hemiSky: 0xeef5ff,
    hemiGround: 0x124532,
    hemiInt: 0.85,
    beamColor: 0xfff3d4,
    beamOpacity: 0.055,
    reverbTail: 0.78,
    reverbWet: 0.26,
    seatPalette: [0x154a3a, 0x1d3557, 0x334155, 0x0f766e, 0x9a6b25, 0x475569]
  },
  {
    id: 'tokyo',
    name: '東京夜賽巨蛋',
    subtitle: 'TOKYO FINALS DOME',
    badge: '高對比夜場',
    bgHex: 0x070a12,
    fogNear: 26,
    fogFar: 62,
    courtCenter: '#1b4f8c',
    courtEdge: '#0e2d54',
    apronHex: '#181e2c',
    apronBase: 0x202736,
    wallHex: 0x0b101b,
    standHex: 0x111827,
    ceilingHex: 0x06080f,
    accentHex: '#38bdf8',
    accentNum: 0x38bdf8,
    secondaryHex: '#f43f5e',
    secondaryNum: 0xf43f5e,
    boardBg: '#050a14',
    keyLightColor: 0xf2f7ff,
    keyLightInt: 2.6,
    rimLightColor: 0xffd1dc,
    rimLightInt: 1.05,
    hemiSky: 0xdbeafe,
    hemiGround: 0x112a4d,
    hemiInt: 0.68,
    beamColor: 0xd9ecff,
    beamOpacity: 0.072,
    reverbTail: 1.05,
    reverbWet: 0.30,
    seatPalette: [0x1e293b, 0x1e3a8a, 0x312e81, 0x881337, 0x0f172a, 0x334155]
  },
  {
    id: 'coastal',
    name: '穹頂晨光館',
    subtitle: 'COASTAL ARENA OPEN',
    badge: '自然天窗',
    bgHex: 0x1c2c38,
    fogNear: 30,
    fogFar: 70,
    courtCenter: '#1b7a78',
    courtEdge: '#b85c38',
    apronHex: '#b38354',
    apronBase: 0xb88959,
    wallHex: 0x243442,
    standHex: 0x2d3f4d,
    ceilingHex: 0x182530,
    accentHex: '#fb923c',
    accentNum: 0xfb923c,
    secondaryHex: '#2dd4bf',
    secondaryNum: 0x2dd4bf,
    boardBg: '#162530',
    keyLightColor: 0xffe4bc,
    keyLightInt: 2.5,
    rimLightColor: 0x99f6e4,
    rimLightInt: 0.85,
    hemiSky: 0xffedd5,
    hemiGround: 0x7c4a2d,
    hemiInt: 0.95,
    beamColor: 0xffdcb0,
    beamOpacity: 0.085,
    reverbTail: 0.62,
    reverbWet: 0.22,
    seatPalette: [0x0f766e, 0x9a3412, 0x334155, 0x0369a1, 0xd97706, 0x475569]
  }
]);

export const RIVALS = Object.freeze([
  {
    id: 'kai',
    name: '林啟揚',
    code: 'TPE',
    title: '節奏控球手',
    tier: 1,
    rating: 78,
    style: '擅長拉吊四角、節奏穩定，適合暖身建立手感。',
    weakness: '高球壓反手底線',
    jerseyHex: '#e2e8f0',
    stripeHex: '#0284c7',
    shortsHex: 0x0f172a,
    accentHex: 0x0284c7,
    hairHex: 0x171412,
    skinTint: 0xe3b18d,
    number: '12',
    ai: {
      speed: 4.5,
      reactDelay: 0.24,
      lungeChance: 0.22,
      smashRate: 0.28,
      dropRate: 0.34,
      netRate: 0.28,
      driveRate: 0.22,
      errorRate: 0.10,
      deception: 0.15,
      aimSpread: 0.55,
      hawkEyeMistakeRate: 0.28
    }
  },
  {
    id: 'ren',
    name: '佐藤 蓮',
    code: 'JPN',
    title: '網前魔術師',
    tier: 2,
    rating: 85,
    style: '極致貼網搓球與突襲假推，專抓站位太深。',
    weakness: '被動平抽壓迫',
    jerseyHex: '#be123c',
    stripeHex: '#fbbf24',
    shortsHex: 0x111827,
    accentHex: 0xf43f5e,
    hairHex: 0x141214,
    skinTint: 0xe8be9e,
    number: '04',
    ai: {
      speed: 5.3,
      reactDelay: 0.16,
      lungeChance: 0.55,
      smashRate: 0.42,
      dropRate: 0.50,
      netRate: 0.62,
      driveRate: 0.36,
      errorRate: 0.06,
      deception: 0.55,
      aimSpread: 0.35,
      hawkEyeMistakeRate: 0.26
    }
  },
  {
    id: 'viktor',
    name: 'V. Holm',
    code: 'DEN',
    title: '北歐重砲',
    tier: 3,
    rating: 91,
    style: '起跳點極高、重殺如雷，正手斜線殺球具毀滅性。',
    weakness: '前場小球連續調動',
    jerseyHex: '#1d4ed8',
    stripeHex: '#f8fafc',
    shortsHex: 0x0f172a,
    accentHex: 0xf59e0b,
    hairHex: 0x8f6b3e,
    skinTint: 0xf0cbb0,
    number: '01',
    ai: {
      speed: 5.7,
      reactDelay: 0.12,
      lungeChance: 0.72,
      smashRate: 0.80,
      dropRate: 0.28,
      netRate: 0.25,
      driveRate: 0.45,
      errorRate: 0.045,
      deception: 0.32,
      aimSpread: 0.24,
      hawkEyeMistakeRate: 0.25
    }
  },
  {
    id: 'chen',
    name: '陳鎮宇',
    code: 'HKG',
    title: '球王全能型',
    tier: 4,
    rating: 97,
    style: '預判極快、攻守一體，幾乎不送出半場高球。',
    weakness: '變速節奏突襲斜線',
    jerseyHex: '#0f172a',
    stripeHex: '#10b981',
    shortsHex: 0x052e22,
    accentHex: 0x10b981,
    hairHex: 0x141416,
    skinTint: 0xdda681,
    number: '07',
    ai: {
      speed: 6.25,
      reactDelay: 0.075,
      lungeChance: 0.88,
      smashRate: 0.68,
      dropRate: 0.46,
      netRate: 0.48,
      driveRate: 0.56,
      errorRate: 0.025,
      deception: 0.68,
      aimSpread: 0.16,
      hawkEyeMistakeRate: 0.25
    }
  }
]);

export const RACKETS = Object.freeze([
  {
    id: 'control',
    name: '控域 Pro-C',
    tag: '均衡甜區',
    desc: '加大甜區容錯、搓球貼網更穩',
    colorHex: 0x10b981,
    gripHex: '#18202c',
    stencilHex: 'rgba(16, 185, 129, 0.92)',
    powerMult: 1.0,
    sweetSpotMult: 1.18,
    recoveryMult: 1.05,
    spinBonus: 1.18
  },
  {
    id: 'speed',
    name: '疾風 Aero-S',
    tag: '極速平抽',
    desc: '揮拍收拍更快、平抽與防守反應提升',
    colorHex: 0x0ea5e9,
    gripHex: '#1c2432',
    stencilHex: 'rgba(56, 189, 248, 0.92)',
    powerMult: 0.98,
    sweetSpotMult: 1.06,
    recoveryMult: 1.24,
    spinBonus: 1.05
  },
  {
    id: 'power',
    name: '重轟 Strike-X',
    tag: '暴力殺球',
    desc: '頭重爆發框、重殺初速 +11% 與更強震波',
    colorHex: 0xf59e0b,
    gripHex: '#18181b',
    stencilHex: 'rgba(245, 158, 11, 0.92)',
    powerMult: 1.11,
    sweetSpotMult: 0.95,
    recoveryMult: 0.96,
    spinBonus: 1.0
  }
]);

export const DRILLS = Object.freeze([
  {
    id: 'smash_def',
    name: '高壓接殺特訓',
    desc: '發球機連續轟出陡峭重殺，穩穩擋網或挑底線連續防守！',
    goalShots: 12,
    icon: '盾'
  },
  {
    id: 'target_zone',
    name: '四隅定點控球',
    desc: '把球精準打進對手場上的發光目標圈，連續命中疊加倍數！',
    goalShots: 12,
    icon: '標'
  },
  {
    id: 'net_duel',
    name: '網前搓球對決',
    desc: '近網高速細膩攻防，用輕滑搓出貼網滾球壓制對手！',
    goalShots: 10,
    icon: '網'
  }
]);

export function getArena(id) {
  return ARENAS.find(a => a.id === id) || ARENAS[0];
}

export function getRival(id) {
  return RIVALS.find(r => r.id === id) || RIVALS[0];
}

export function getRacket(id) {
  return RACKETS.find(r => r.id === id) || RACKETS[0];
}

export function getDrill(id) {
  return DRILLS.find(d => d.id === id) || DRILLS[0];
}
