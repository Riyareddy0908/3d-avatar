import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { button, useControls } from "leva";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useSpeech } from "../hooks/useSpeech";

const PREFIX = "mixamorig7:";
const HEAD_BONE = PREFIX + "Head";
const JAW_BONE  = PREFIX + "Jaw"; // may not exist

export function Avatar(props) {
  const { scene } = useGLTF("/models/avatar.glb");
  const { animations } = useGLTF("/models/animations.glb");
  const { message, onMessagePlayed, loading } = useSpeech();
  const [lipsync, setLipsync] = useState();

  const group = useRef();
  const { actions, mixer } = useAnimations(animations, group);
  const [animation, setAnimation] = useState("Idle");
  const [audio, setAudio] = useState();

  // Clone scene so it can be reused
  const clonedScene = React.useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    if (!message) {
      setAnimation(loading ? "ThoughtfulHeadShake" : "Idle");
      return;
    }
    setAnimation(message.animation || "TalkingOne");
    setLipsync(message.lipsync);
    const a = new Audio("data:audio/mp3;base64," + message.audio);
    a.play().catch(() => onMessagePlayed());
    setAudio(a);
    a.onended = onMessagePlayed;
    a.onerror = onMessagePlayed;
  }, [message, loading]);

  useEffect(() => {
    if (!actions[animation]) {
      // Fallback to first available animation
      const first = Object.keys(actions)[0];
      if (first) actions[first].reset().fadeIn(0.5).play();
      return;
    }
    actions[animation].reset().fadeIn(mixer.stats.actions.inUse === 0 ? 0 : 0.5).play();
    return () => { if (actions[animation]) actions[animation].fadeOut(0.5); };
  }, [animation]);

  // Jaw-bone lip sync — move head bone slightly to simulate talking
  useFrame(() => {
    if (!message || !lipsync || !audio) return;
    const t = audio.currentTime;
    const cue = lipsync.mouthCues?.find(c => t >= c.start && t <= c.end);
    if (!cue) return;

    // Animate head bone for lip sync approximation
    clonedScene.traverse(obj => {
      if (obj.isBone && obj.name === HEAD_BONE) {
        const open = ["A","B","C","D","E"].includes(cue.value) ? 0.04 : 0;
        obj.rotation.x = THREE.MathUtils.lerp(obj.rotation.x, open, 0.3);
      }
    });
  });

  // Blink
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    let t;
    const next = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => { setBlink(false); next(); }, 150);
      }, THREE.MathUtils.randInt(1500, 5000));
    };
    next();
    return () => clearTimeout(t);
  }, []);

  useControls("Animation", {
    animation: {
      value: animation,
      options: animations.map(a => a.name),
      onChange: v => setAnimation(v),
    },
  });

  return (
    <group ref={group} {...props} dispose={null} position={[0, -1, 0]}>
      <primitive object={clonedScene} />
    </group>
  );
}

useGLTF.preload("/models/avatar.glb");
useGLTF.preload("/models/animations.glb");
