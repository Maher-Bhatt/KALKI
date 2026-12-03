import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import modelUrl from '../../../../../assets/companion/riff/riff.glb?url'
import { Mascot, type Pose } from './Mascot'

interface Props {
  pose: Pose
  size?: number
  mouth?: number
  tilt?: number
  facing?: 1 | -1
  paused?: boolean
  interactive?: boolean
  headOnly?: boolean
}

/** The desktop and Settings load the same Blender-exported model and clips. */
export function Riff3D(props: Props) {
  const { size = 160, interactive = false, headOnly = false } = props
  const host = useRef<HTMLDivElement>(null)
  const current = useRef(props)
  current.current = props
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!host.current) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      setFailed(true)
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(size, size)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    host.current.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xdaf4ff, 0x33404b, 2.5))
    const key = new THREE.DirectionalLight(0xffedd2, 3)
    key.position.set(-3, 5, 5)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0x7edbd4, 2)
    rim.position.set(3, 3, -3)
    scene.add(rim)
    const camera = new THREE.OrthographicCamera(-1.8, 1.8, 1.8, -1.8, .1, 50)
    camera.position.set(.4, 1.7, 8)
    camera.lookAt(0, 1.45, 0)
    if (headOnly) {
      camera.position.set(0, 2.2, 8)
      camera.lookAt(0, 2.2, 0)
      camera.zoom = 1.9
      camera.updateProjectionMatrix()
    }
    const controls = interactive ? new OrbitControls(camera, renderer.domElement) : null
    if (controls) {
      controls.target.set(0, 1.45, 0)
      controls.enablePan = false
      controls.minZoom = .8
      controls.maxZoom = 1.5
      controls.update()
    }
    let disposed = false
    let model: THREE.Group | undefined
    let mixer: THREE.AnimationMixer | undefined
    let clips: THREE.AnimationClip[] = []
    let action: THREE.AnimationAction | undefined
    let previousPose = ''
    let blinkTime = 0
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const disposeModel = (group: THREE.Group) => group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose()
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
        materials.forEach((material) => material.dispose())
      }
    })
    new GLTFLoader().load(modelUrl, (gltf) => {
      if (disposed) { disposeModel(gltf.scene); return }
      model = gltf.scene
      // Matte toon shading keeps the small desktop silhouette readable.
      model.traverse((object) => {
        object.userData.restScale = object.scale.clone()
        if (!(object instanceof THREE.Mesh)) return
        const old = Array.isArray(object.material) ? object.material : [object.material]
        const toon = old.map((material) => {
          const original = material as THREE.MeshStandardMaterial
          const replacement = new THREE.MeshToonMaterial({ color: original.color, side: original.side })
          original.dispose()
          return replacement
        })
        object.material = Array.isArray(object.material) ? toon : toon[0]
      })
      scene.add(model)
      clips = gltf.animations
      mixer = new THREE.AnimationMixer(model)
    }, undefined, () => { if (!disposed) setFailed(true) })
    let last = 0
    let frame = 0
    let wasPaused = false
    const render = (now: number) => {
      frame = requestAnimationFrame(render)
      if (now - last < 1000 / 30) return
      const delta = Math.min((now - last) / 1000, .1)
      last = now
      const p = current.current
      const paused = Boolean(p.paused || document.hidden || motion.matches)
      const changed = previousPose !== p.pose
      if (model && mixer && changed) {
        const clip = THREE.AnimationClip.findByName(clips, p.pose)
          ?? THREE.AnimationClip.findByName(clips, 'idle')
        if (clip) {
          const next = mixer.clipAction(clip).reset()
          const once = ['enter', 'drop', 'wake', 'teleport-in', 'teleport-out'].includes(p.pose)
          next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity)
          next.clampWhenFinished = once
          next.play()
          if (action && action !== next) next.crossFadeFrom(action, .22, true)
          action = next
        }
        previousPose = p.pose
      }
      if (paused && wasPaused && !changed && !interactive) return
      wasPaused = paused
      if (mixer) mixer.update(paused ? 0 : delta)
      if (model) {
        if (!paused) blinkTime += delta
        const sleeping = p.pose === 'sleep' || p.pose === 'yawn'
        const angry = p.pose === 'rage' || p.pose === 'annoyed'
        model.traverse((object) => {
          if (!object.name.startsWith('Eye') && !object.name.startsWith('Glint')) return
          const rest = object.userData.restScale as THREE.Vector3 | undefined
          if (!rest) return
          object.scale.copy(rest)
          object.scale.y *= sleeping ? .08 : angry ? .35 : blinkTime % 5 > 4.85 ? .1 : 1
          object.rotation.z = angry ? (object.position.x < 0 ? -.22 : .22) : 0
          if (object instanceof THREE.Mesh && object.name.startsWith('Eye')) {
            (object.material as THREE.MeshToonMaterial).color.set(angry ? '#df684c' : '#dadcdd')
          }
        })
        if (!interactive) {
          model.rotation.y = p.facing === -1 ? -.3 : .3
          model.rotation.z = -(p.tilt ?? 0) * Math.PI / 180
        }
        const headphones = model.getObjectByName('Headphones')
        if (headphones) headphones.visible = ['dance', 'listen', 'head-bob', 'air-guitar'].includes(p.pose)
        const laptop = model.getObjectByName('Laptop')
        if (laptop) laptop.visible = p.pose === 'work' || p.pose === 'think'
        const chair = model.getObjectByName('Chair')
        if (chair) chair.visible = p.pose === 'sit-chair' || p.pose === 'watch-movie'
        const mouth = model.getObjectByName('Mouth')
        if (mouth && p.pose === 'speak') mouth.scale.y = .035 * (1 + Math.max(0, p.mouth ?? 0) * 3)
      }
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(render)
    const lost = (event: Event) => { event.preventDefault(); setFailed(true) }
    renderer.domElement.addEventListener('webglcontextlost', lost)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      controls?.dispose()
      mixer?.stopAllAction()
      if (model) {
        mixer?.uncacheRoot(model)
        disposeModel(model)
      }
      renderer.domElement.removeEventListener('webglcontextlost', lost)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [size, interactive, headOnly])

  if (failed) return <Mascot {...props} />
  return <div ref={host} style={{ width: size, height: size }} role="img" aria-label={`Riff the cat, ${props.pose}`} />
}
