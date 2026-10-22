import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

function EcorcheModel({ opacity = 1, ...props }) {
  const { scene } = useGLTF('/models/ecorche/ecorche_-_anatomy_study/scene.gltf');

  // Clone the loaded scene so we never mutate the shared/cached original — repeated
  // hot-reloads were measuring and re-scaling the SAME shared object each time,
  // which is why the size kept flip-flopping between runs.
  const model = useMemo(() => scene.clone(true), [scene]);
  const ref = useRef();

  useEffect(() => {
    if (!ref.current) return;

    // Always reset before measuring, so this is safe to run more than once.
    ref.current.scale.set(1, 1, 1);
    ref.current.position.set(0, 0, 0);

    const box = new THREE.Box3().setFromObject(ref.current);
    const size = new THREE.Vector3();
    box.getSize(size);

    const targetHeight = 2.6; // matches the height your scene already uses (head to feet)
    const scale = targetHeight / size.y;
    ref.current.scale.setScalar(scale);

    const box2 = new THREE.Box3().setFromObject(ref.current);
    const center2 = new THREE.Vector3();
    box2.getCenter(center2);
    ref.current.position.x -= center2.x;
    ref.current.position.z -= center2.z;
    ref.current.position.y -= box2.min.y;
  }, [model]);

  useEffect(() => {
    model.traverse((child) => {
      if (child.isMesh) {
        child.material.transparent = true;
        child.material.opacity = opacity;
        child.material.depthWrite = opacity > 0.5;
      }
    });
  }, [model, opacity]);

  return <primitive ref={ref} object={model} {...props} />;
}

useGLTF.preload('/models/ecorche/ecorche_-_anatomy_study/scene.gltf');

export default EcorcheModel;