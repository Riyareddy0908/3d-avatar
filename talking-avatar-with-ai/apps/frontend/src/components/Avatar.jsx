import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { button, useControls } from "leva";
import React, { useEffect, useRef, useState, useMemo } from "react";

import * as THREE from "three";
import { useSpeech } from "../hooks/useSpeech";
import facialExpressions from "../constants/facialExpressions";
import visemesMapping, { mouthOpenIntensity, mouthSmileIntensity } from "../constants/visemesMapping";
import morphTargets from "../constants/morphTargets";

export function Avatar(props) {
  const { nodes, materials, scene } = useGLTF("/models/avatar.glb");
  const { animations } = useGLTF("/models/animations.glb");
  const { message, onMessagePlayed, loading } = useSpeech();
  const lipsyncRef = useRef();
  const audioRef = useRef();
  const [setupMode, setSetupMode] = useState(false);

  useEffect(() => {
    if (!message) {
      setAnimation(loading ? "ThoughtfulHeadShake" : "Idle");
      return;
    }
    setAnimation(message.animation);
    setFacialExpression(message.facialExpression);
    lipsyncRef.current = message.lipsync;
    const audio = new Audio("data:audio/mp3;base64," + message.audio);
    audioRef.current = audio;
    audio.play().catch(() => onMessagePlayed());
    audio.onended = onMessagePlayed;
    audio.onerror = onMessagePlayed;
  }, [message, loading]);


  const group = useRef();
  const morphMeshRefs = useRef([]);
  const { actions, mixer } = useAnimations(animations, group);
  const [animation, setAnimation] = useState(animations.find((a) => a.name === "Idle") ? "Idle" : animations[0].name);
  useEffect(() => {
    if (actions[animation]) {
      actions[animation]
        .reset()
        .fadeIn(mixer.stats.actions.inUse === 0 ? 0 : 0.5)
        .play();
      return () => {
        if (actions[animation]) {
          actions[animation].fadeOut(0.5);
        }
      };
    }
  }, [animation]);

  const lerpMorphTarget = (target, value, speed = 0.1) => {
    for (const mesh of morphMeshRefs.current) {
      if (!mesh || !mesh.morphTargetDictionary) continue;
      const index = mesh.morphTargetDictionary[target];
      if (index === undefined) continue;
      mesh.morphTargetInfluences[index] = THREE.MathUtils.lerp(
        mesh.morphTargetInfluences[index],
        value,
        speed
      );
    }
  };

  // Writes an absolute influence — used by the lipsync smoother, which keeps
  // its own state so the easing stays framerate-independent.
  const setMorphTarget = (target, value) => {
    for (const mesh of morphMeshRefs.current) {
      if (!mesh || !mesh.morphTargetDictionary) continue;
      const index = mesh.morphTargetDictionary[target];
      if (index === undefined) continue;
      mesh.morphTargetInfluences[index] = value;
    }
  };

  const mouthOpenValue = useRef(0);
  const mouthSmileValue = useRef(0);

  // The mouth interior sits in shadow, so give the teeth a touch of self-lit
  // bounce — otherwise they read as a black gap when the jaw opens.
  useEffect(() => {
    const teeth = materials.Wolf3D_Teeth;
    if (!teeth) return;
    teeth.emissive = new THREE.Color(0xffffff);
    teeth.emissiveIntensity = 0.25;
    teeth.needsUpdate = true;
  }, [materials]);

  const [blink, setBlink] = useState(false);
  const [facialExpression, setFacialExpression] = useState("");

  useFrame((state, delta) => {
    !setupMode &&
      morphTargets.forEach((key) => {
        const mapping = facialExpressions[facialExpression];
        if (key === "eyeBlinkLeft" || key === "eyeBlinkRight") {
          return;
        }
        if (key === "mouthOpen" || key === "mouthSmile") {
          return; // handled by the lipsync smoother below
        }
        if (mapping && mapping[key]) {
          lerpMorphTarget(key, mapping[key], 0.1);
        } else {
          lerpMorphTarget(key, 0, 0.1);
        }
      });

    lerpMorphTarget("eyeBlinkLeft", blink ? 1 : 0, 0.5);
    lerpMorphTarget("eyeBlinkRight", blink ? 1 : 0, 0.5);

    if (setupMode) return;

    const audio = audioRef.current;
    const lipsync = lipsyncRef.current;
    const appliedMorphTargets = [];

    // Resting pose from the current facial expression, so lipsync blends on top
    const expression = facialExpressions[facialExpression] || {};
    let targetOpen = expression.mouthOpen ?? 0;
    let targetSmile = expression.mouthSmile ?? 0;

    if (message && lipsync && audio && !audio.paused) {
      const currentAudioTime = audio.currentTime;
      for (let i = 0; i < lipsync.mouthCues.length; i++) {
        const mouthCue = lipsync.mouthCues[i];
        if (currentAudioTime >= mouthCue.start && currentAudioTime <= mouthCue.end) {
          const visemeTarget = visemesMapping[mouthCue.value];
          appliedMorphTargets.push(visemeTarget);
          lerpMorphTarget(visemeTarget, 1, 0.3);
          targetOpen = Math.max(targetOpen, mouthOpenIntensity[mouthCue.value] ?? 0);
          targetSmile = Math.max(targetSmile, mouthSmileIntensity[mouthCue.value] ?? 0);
          break;
        }
      }
    }

    // Exponential smoothing — same easing regardless of framerate. The rate is
    // tuned so a ~46ms mouth cue still gets most of the way to its target.
    const ease = 1 - Math.exp(-26 * delta);
    mouthOpenValue.current += (targetOpen - mouthOpenValue.current) * ease;
    mouthSmileValue.current += (targetSmile - mouthSmileValue.current) * ease;
    setMorphTarget("mouthOpen", mouthOpenValue.current);
    setMorphTarget("mouthSmile", mouthSmileValue.current);

    Object.values(visemesMapping).forEach((value) => {
      if (appliedMorphTargets.includes(value)) return;
      lerpMorphTarget(value, 0, 0.1);
    });
  });

  useControls("FacialExpressions", {
    animation: {
      value: animation,
      options: animations.map((a) => a.name),
      onChange: (value) => setAnimation(value),
    },
    facialExpression: {
      options: Object.keys(facialExpressions),
      onChange: (value) => setFacialExpression(value),
    },
    setupMode: button(() => {
      setSetupMode(!setupMode);
    }),
    logMorphTargetValues: button(() => {
      const emotionValues = {};
      Object.values(nodes).forEach((node) => {
        if (node.morphTargetInfluences && node.morphTargetDictionary) {
          morphTargets.forEach((key) => {
            if (key === "eyeBlinkLeft" || key === "eyeBlinkRight") {
              return;
            }
            const value = node.morphTargetInfluences[node.morphTargetDictionary[key]];
            if (value > 0.01) {
              emotionValues[key] = value;
            }
          });
        }
      });
      console.log(JSON.stringify(emotionValues, null, 2));
    }),
  });

  useControls("MorphTarget", () =>
    Object.assign(
      {},
      ...morphTargets.map((key) => {
        return {
          [key]: {
            label: key,
            value: 0,
            min: 0,
            max: 1,
            onChange: (val) => {
              lerpMorphTarget(key, val, 0.1);
            },
          },
        };
      })
    )
  );

  useEffect(() => {
    let blinkTimeout;
    const nextBlink = () => {
      blinkTimeout = setTimeout(() => {
        setBlink(true);
        setTimeout(() => {
          setBlink(false);
          nextBlink();
        }, 200);
      }, THREE.MathUtils.randInt(1000, 5000));
    };
    nextBlink();
    return () => clearTimeout(blinkTimeout);
  }, []);

  return (
    <group {...props} dispose={null} ref={group} position={[0, -0.5, 0]}>
      <primitive object={nodes.Hips} />
      <skinnedMesh
        name="EyeLeft"
        geometry={nodes.EyeLeft.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeLeft.skeleton}
        morphTargetDictionary={nodes.EyeLeft.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeLeft.morphTargetInfluences}
        ref={(m) => { morphMeshRefs.current[0] = m; }}
      />
      <skinnedMesh
        name="EyeRight"
        geometry={nodes.EyeRight.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeRight.skeleton}
        morphTargetDictionary={nodes.EyeRight.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeRight.morphTargetInfluences}
        ref={(m) => { morphMeshRefs.current[1] = m; }}
      />
      <skinnedMesh
        name="Wolf3D_Head"
        geometry={nodes.Wolf3D_Head.geometry}
        material={materials.Wolf3D_Skin}
        skeleton={nodes.Wolf3D_Head.skeleton}
        morphTargetDictionary={nodes.Wolf3D_Head.morphTargetDictionary}
        morphTargetInfluences={nodes.Wolf3D_Head.morphTargetInfluences}
        ref={(m) => { morphMeshRefs.current[2] = m; }}
      />
      <skinnedMesh
        name="Wolf3D_Teeth"
        geometry={nodes.Wolf3D_Teeth.geometry}
        material={materials.Wolf3D_Teeth}
        skeleton={nodes.Wolf3D_Teeth.skeleton}
        morphTargetDictionary={nodes.Wolf3D_Teeth.morphTargetDictionary}
        morphTargetInfluences={nodes.Wolf3D_Teeth.morphTargetInfluences}
        ref={(m) => { morphMeshRefs.current[3] = m; }}
      />
      {nodes.Wolf3D_Glasses && (
        <skinnedMesh
          geometry={nodes.Wolf3D_Glasses.geometry}
          material={materials.Wolf3D_Glasses}
          skeleton={nodes.Wolf3D_Glasses.skeleton}
        />
      )}
      {nodes.Wolf3D_Headwear && (
        <skinnedMesh
          geometry={nodes.Wolf3D_Headwear.geometry}
          material={materials.Wolf3D_Headwear}
          skeleton={nodes.Wolf3D_Headwear.skeleton}
        />
      )}
      {nodes.Wolf3D_Hair && (
        <skinnedMesh
          geometry={nodes.Wolf3D_Hair.geometry}
          material={materials.Wolf3D_Hair}
          skeleton={nodes.Wolf3D_Hair.skeleton}
        />
      )}
      {nodes.Wolf3D_Beard && (
        <skinnedMesh
          geometry={nodes.Wolf3D_Beard.geometry}
          material={materials.Wolf3D_Beard}
          skeleton={nodes.Wolf3D_Beard.skeleton}
        />
      )}
      <skinnedMesh
        geometry={nodes.Wolf3D_Body.geometry}
        material={materials.Wolf3D_Body}
        skeleton={nodes.Wolf3D_Body.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Bottom.geometry}
        material={materials.Wolf3D_Outfit_Bottom}
        skeleton={nodes.Wolf3D_Outfit_Bottom.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Footwear.geometry}
        material={materials.Wolf3D_Outfit_Footwear}
        skeleton={nodes.Wolf3D_Outfit_Footwear.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Top.geometry}
        material={materials.Wolf3D_Outfit_Top}
        skeleton={nodes.Wolf3D_Outfit_Top.skeleton}
      />
    </group>
  );
}

useGLTF.preload("/models/avatar.glb");
