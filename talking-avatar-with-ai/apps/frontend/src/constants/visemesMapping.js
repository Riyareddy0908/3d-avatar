// Maps Rhubarb mouth cues to morph target name + intensity
// Supports both full-viseme RPM avatars and simple mouthOpen-only avatars
const visemesMapping = {
  A: "viseme_PP",   // B, M, P — lips closed
  B: "viseme_kk",   // EE, IH
  C: "viseme_I",    // AH
  D: "viseme_AA",   // AE, AH open
  E: "viseme_O",    // OH, AW
  F: "viseme_U",    // OO, W
  G: "viseme_FF",   // F, V
  H: "viseme_TH",   // TH
  X: "viseme_PP",   // silence/rest
};

// Fallback intensities for mouthOpen when viseme_* targets are absent
export const mouthOpenIntensity = {
  A: 0.0,   // B, M, P — lips fully closed
  B: 0.35,  // EE, IH — narrow, teeth showing
  C: 0.6,   // AH
  D: 1.0,   // AA — wide open, teeth clearly visible
  E: 0.75,  // OH, AW
  F: 0.45,  // OO, W — rounded
  G: 0.2,   // F, V — lower lip to teeth
  H: 0.4,   // TH — tongue between teeth
  X: 0.0,   // silence
};

// Lateral lip spread — pulls lips back off the teeth so they read on camera
export const mouthSmileIntensity = {
  A: 0.0,
  B: 0.65,  // EE spreads the lips wide
  C: 0.35,
  D: 0.3,
  E: 0.0,   // OH is rounded, no spread
  F: 0.0,   // OO is rounded, no spread
  G: 0.4,   // F, V bares the upper teeth
  H: 0.45,  // TH bares the teeth
  X: 0.0,
};

export default visemesMapping;
