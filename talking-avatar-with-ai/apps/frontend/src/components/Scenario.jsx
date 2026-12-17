import { CameraControls, Environment } from "@react-three/drei";
import { useEffect, useRef } from "react";
import { Avatar } from "./Avatar";

export const Scenario = () => {
  const cameraControls = useRef();
  useEffect(() => {
    cameraControls.current.setLookAt(0, 2.2, 5, 0, 1.0, 0, true);
  }, []);
  return (
    <>
      <CameraControls ref={cameraControls} />
      <Environment preset="sunset" />
      {/* The HDRI alone leaves the mouth cavity unlit, so the teeth read black
          once mouthOpen drives the jaw down. A soft fill from camera-front
          lights the interior without washing out the sunset key. */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[0, 1.5, 4]} intensity={0.8} />
      <Avatar />
    </>
  );
};
