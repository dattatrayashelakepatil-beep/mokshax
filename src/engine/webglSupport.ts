/**
 * Lightweight WebGL capability probe shared by eligibility checks and the
 * engine. Deliberately free of `three` imports so boot-time capability checks
 * do not pull the 3D bundle onto the critical path.
 */
let cachedWebGLAvailable: boolean | null = null

export function isWebGLAvailable(): boolean {
  if (cachedWebGLAvailable !== null) return cachedWebGLAvailable
  try {
    const canvas = document.createElement('canvas')
    cachedWebGLAvailable = !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    )
    return cachedWebGLAvailable
  } catch {
    cachedWebGLAvailable = false
    return false
  }
}
