import type { CSSProperties } from 'react'

export type PublicationAssetLayout = {
  stampX?: number; stampY?: number; stampWidth?: number
  stampXPercent?: number; stampYPercent?: number
  signatureXPercent?: number; signatureYPercent?: number; signatureWidthPercent?: number
}

export function getPublicationAssetPlacement(layout: PublicationAssetLayout = {}, kind: 'stamp' | 'signature'): CSSProperties {
  const stamp = kind === 'stamp'
  const xPercent = stamp ? layout.stampXPercent : layout.signatureXPercent
  const yPercent = stamp ? layout.stampYPercent : layout.signatureYPercent
  const legacyX = stamp && xPercent === undefined ? layout.stampX || 0 : null
  const legacyY = stamp && yPercent === undefined ? layout.stampY || 0 : null
  const width = stamp ? layout.stampWidth || 34 : layout.signatureWidthPercent || 72
  return {
    position: 'absolute',
    left: legacyX === null ? `calc(50% + ${xPercent || 0}%)` : `calc(50% + ${legacyX}px)`,
    top: legacyY === null ? `calc(50% + ${yPercent || 0}%)` : `calc(50% + ${legacyY}px)`,
    transform: 'translate(-50%, -50%)',
    width: `${width}%`,
    maxHeight: stamp ? '64px' : '42px',
    maxWidth: stamp ? 'none' : '92%',
    objectFit: 'contain',
    pointerEvents: 'none',
  }
}

export function getPublicationAssetPlacementCss(layout: PublicationAssetLayout = {}, kind: 'stamp' | 'signature'): string {
  const style = getPublicationAssetPlacement(layout, kind)
  return ['position:absolute', `left:${style.left}`, `top:${style.top}`, `transform:${style.transform}`, `width:${style.width}`, `max-height:${style.maxHeight}`, `max-width:${style.maxWidth}`, 'object-fit:contain', 'pointer-events:none'].join(';')
}
