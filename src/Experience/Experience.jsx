import React, { Suspense, useMemo, useRef, useEffect, useState } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import {
  OrbitControls,
  useGLTF,
  Environment,
  Line,
  View,
} from "@react-three/drei"; // 🔧 UPDATED (added Line)
import { useThree } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import * as THREE from "three";
import { Water } from "three-stdlib";
import {
  EffectComposer,
  Bloom,
  Outline,
  Selection,
  Select,
} from "@react-three/postprocessing";

// Icons
import AudioOn from "../assets/icons/AudioOn.svg";
import AudioOff from "../assets/icons/AudioOff.svg";
import Pause from "../assets/icons/Pause.svg";
import Play from "../assets/icons/Play.svg";
import Exit from "../assets/icons/Exit.svg";
import Info from "../assets/icons/Info.svg";
import Close from "../assets/icons/Close2.svg";
import Statue from "../assets/icons/statue.svg";
import Statue2 from "../assets/icons/statue2.svg";
import Explore from "../assets/icons/Explore.svg";
import Next from "../assets/icons/NEXT.svg";
import LeftArrow from "../assets/icons/Left.svg";
import RightArrow from "../assets/icons/Right.svg";
import InfoTablet from "../assets/icons/infotablet.svg";

let globalAudio = null;

// --------------------
// SOUND EFFECTS — ALWAYS PLAY (independent of globalAudio)
// --------------------
const clickSound = new Audio("/audio/click.mp3");
const popupSound = new Audio("/audio/popup.mp3");

// Set faster response (less latency)
clickSound.preload = "auto";
popupSound.preload = "auto";
clickSound.volume = 0.7;
popupSound.volume = 0.8;

// Prevent them from being blocked by globalAudio state
let lastClick = 0;
const playClick = () => {
  const now = Date.now();
  if (now - lastClick < 100) return; // debounce for spam protection
  lastClick = now;
  try {
    const clone = clickSound.cloneNode(); // creates a new instance so it can overlap
    clone.volume = 0.7;
    clone.play().catch(() => {}); // no user gesture dependency
  } catch (err) {
    console.warn("Click sound failed:", err);
  }
};

const playPopup = () => {
  try {
    const clone = popupSound.cloneNode(); // independent playback each time
    clone.volume = 0.8;
    clone.play().catch(() => {});
  } catch (err) {
    console.warn("Popup sound failed:", err);
  }
};

// --------------------
// INTRO OVERLAY (CROSSFADE + NAVIGATION ARROWS + FIXED BUTTON POSITIONING + HALO GLOW + NEXT PULSE + LOADER)
// --------------------

import { useProgress } from "@react-three/drei"; // ✅ added for load detection

const IntroOverlay = ({ onExplore }) => {
  const [stage, setStage] = useState(1);
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(0); // loader state
  const { progress: sceneProgress } = useProgress(); // ✅ from Drei for actual scene load progress
  const [zooming, setZooming] = useState(false);

  // ✨ Clamp helpers (percent-safe)
  const clampPct = (v) =>
    Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0));
  const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

  // Animate loader from 0 → 100 once scene is fully loaded
  useEffect(() => {
    if (sceneProgress >= 100) {
      let current = 0;
      const increment = 5; // ✅ increments by 5s (can change to 10 if you prefer)
      const interval = setInterval(() => {
        current += increment;
        if (current > 100) current = 100;
        setProgress(current);
        if (current >= 100) clearInterval(interval);
      }, 100); // speed of animation (100ms per step)

      return () => clearInterval(interval);
    }
  }, [sceneProgress]);

  // 🔥 Function to animate progress smoothly
  // 🔁 Smooth, non-negative, non-decreasing progress animation
  const rafRef = useRef();
  const animateProgress = (targetPct) => {
    // cancel any in-flight animation
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    // current displayed progress (whatever state you're using)
    const start = progress; // <-- keep using your existing progress state
    // target cannot be below 0, cannot exceed 100, and cannot go backwards
    const clampedTarget = Math.max(start, clampPct(targetPct));

    const duration = 600; // ms
    const t0 = performance.now();

    const tick = (now) => {
      const t = clamp01((now - t0) / duration); // 0..1
      const eased = t * (2 - t); // ease-out
      const next = start + (clampedTarget - start) * eased;
      setProgress(next); // <-- your existing setProgress

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    // If there’s nothing to animate (already at/above target), bail
    if (clampedTarget <= start) return;

    rafRef.current = requestAnimationFrame(tick);
  };

  const handleNext = () => {
    setZooming(true); // 👈 start zoom-out effect
    animateProgress(100);

    // Wait for zoom to complete before switching to the next stage
    setTimeout(() => {
      setStage((prev) => Math.min(prev + 1, 2));
      setZooming(false);
    }, 1000); // matches the CSS zoom animation duration
  };

  const handlePrev = () => {
    setStage((prev) => Math.max(prev - 1, 1));
    animateProgress(50); // ✅ return to 50% if going back
  };

  const handleExploreClick = () => {
    setVisible(false);
    setTimeout(onExplore, 800);
  };

  // 🔥 keep your original keyframes exactly as they were
  useEffect(() => {
    const style = document.createElement("style");
    style.innerHTML = `
      @keyframes pulseGlow {
        0% { transform: scale(1); opacity: 0.9; }
        50% { transform: scale(1.05); opacity: 1; }
        100% { transform: scale(1); opacity: 0.9; }
      }

      @keyframes pulseHalo {
        0% { transform: scale(1); opacity: 0.8; }
        50% { transform: scale(1.15); opacity: 1; }
        100% { transform: scale(1); opacity: 0.8; }
      }

      @keyframes pulseSubtle {
        0% { transform: scale(1); opacity: 0.95; }
        50% { transform: scale(1.05); opacity: 1; }
        100% { transform: scale(1); opacity: 0.95; }
      }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        background: "rgba(0, 0, 0, 0.5)", // ✅ unchanged
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        opacity: visible ? 1 : 0,
        transition: "opacity 1s ease-in-out",
        zIndex: 50,
        overflow: "hidden",
      }}
    >
      {/* 🗿 Crossfade container — absolutely untouched */}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "750px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Statue 1 */}
        <img
          src={Statue}
          alt="Intro Statue"
          style={{
            width: "100%",
            height: "auto",
            position: "absolute",
            top: "-400px",
            left: 0,
            opacity: stage === 1 ? 1 : 0,
            transform: zooming ? "scale(1.2)" : "scale(1)",
            transition: "opacity 1.5s ease-in-out, transform 1s ease-in-out",
            filter: "drop-shadow(0 0 20px rgba(255,255,255,0.4))",
            zIndex: 1,
          }}
        />

        {/* Statue 2 */}
        <img
          src={Statue2}
          alt="Navigation Statue"
          style={{
            width: "100%",
            height: "auto",
            position: "absolute",
            top: "-400px",
            left: 0,
            opacity: stage === 2 ? 1 : 0,
            transform: zooming ? "scale(1.2)" : "scale(1)",
            transition: "opacity 1.5s ease-in-out, transform 1s ease-in-out",
            filter: "drop-shadow(0 0 20px rgba(255,255,255,0.4))",
            zIndex: 1,
          }}
        />
      </div>

      {/* 🧭 LOADER — Added directly below statues, not moving anything */}
      <div
        style={{
          position: "absolute",
          bottom: "5%", // ✅ BELOW statues, adjustable
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 4,
        }}
      >
        {/* Loader percentage */}
        <div
          style={{
            color: "#e6ffa0",
            fontSize: "2rem",
            fontWeight: "600",
            fontFamily: "monospace",
            letterSpacing: "2px",
            textShadow: "0 0 10px rgba(230,255,160,0.6)",
            marginBottom: "10px",
          }}
        >
          {Math.round(progress)}%
        </div>

        {/* Loader bar */}
        <div
          style={{
            width: "220px",
            height: "6px",
            background: "rgba(255,255,255,0.15)",
            borderRadius: "4px",
            overflow: "hidden",
            boxShadow: "0 0 15px rgba(230,255,160,0.3)",
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: "100%",
              background:
                "linear-gradient(90deg, rgba(230,255,160,1) 0%, rgba(200,255,180,1) 100%)",
              transition: "width 0.4s ease-in-out",
              boxShadow: "0 0 15px rgba(230,255,160,0.8)",
            }}
          />
        </div>
      </div>

      {/* ⬇️ Your original buttons — completely untouched */}
      {stage === 1 ? (
        <img
          src={Next}
          alt="Next"
          onClick={() => {
            playClick();
            handleNext();
          }}
          style={{
            position: "absolute",
            bottom: "25%",
            zIndex: 3,
            width: "160px",
            height: "auto",
            cursor: "pointer",
            filter: "drop-shadow(0 0 8px rgba(255,255,255,0.4))",
            animation: "pulseSubtle 2s ease-in-out infinite", // ✅ now visibly pulsing
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.animationPlayState = "paused"; // pause pulse when hovering
            e.currentTarget.style.transform = "scale(1.1)";
            e.currentTarget.style.transition = "transform 0.2s ease";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.animationPlayState = "running"; // resume pulse
            e.currentTarget.style.transform = "scale(1.0)";
          }}
        />
      ) : (
        <div
          style={{
            position: "absolute",
            bottom: "25%",
            zIndex: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* ✨ Halo layer */}
          <div
            style={{
              position: "absolute",
              width: "100px",
              height: "100px",
              borderRadius: "50%",
              background:
                "radial-gradient(circle, rgba(230,255,160,0.9) 0%, rgba(230,255,160,0.05) 80%)",
              filter: "blur(25px)",
              animation: "pulseHalo 2s ease-in-out infinite",
              zIndex: 2,
            }}
          />

          {/* 🌟 Actual Explore button */}
          <img
            src={Explore}
            alt="Explore"
            onClick={() => {
              playClick();
              handleExploreClick();
            }}
            style={{
              width: "180px",
              height: "auto",
              cursor: "pointer",
              bottom: "20%",
              zIndex: 3,
              filter:
                "drop-shadow(0 0 15px rgba(230,255,160,0.8)) drop-shadow(0 0 40px rgba(230,255,160,0.4))",
              animation: "pulseGlow 2s ease-in-out infinite",
              transition: "transform 0.3s ease, opacity 0.3s ease",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.transform = "scale(1.1)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.transform = "scale(1.0)")
            }
          />
        </div>
      )}

      {/* ⬅️ LEFT ARROW — untouched */}
      {stage > 1 && (
        <img
          src={LeftArrow}
          alt="Previous"
          onClick={() => {
            playClick();
            handlePrev();
          }}
          style={{
            position: "absolute",
            left: "10%",
            top: "50%",
            transform: "translateY(-50%)",
            width: "80px",
            height: "auto",
            zIndex: 3,
            cursor: "pointer",
            transition: "transform 0.3s ease",
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.transform = "translateY(-50%) scale(1.1)")
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.transform = "translateY(-50%) scale(1.0)")
          }
        />
      )}
    </div>
  );
};
// --------------------
// Utility hook
// --------------------
const useClonedGLTF = (path) => {
  const { scene } = useGLTF(path);
  return useMemo(() => scene.clone(true), [scene]);
};

// Preload all models
[
  "/main.glb",
  "/mask.glb",
  "/sphere.glb",
  "/fragments.glb",
  "/404.glb",
  "/home.glb",
  "/cyberlove.glb",
  "/sea.glb",
  "/cancelled.glb",
  "/digi.glb",
  "/muse.glb",
  "/arch.glb",
  "/cube.glb",
  "/icosphere.glb",
  "/sphere1.glb",
  "/sphere2.glb",
].forEach(useGLTF.preload);

// --------------------
// ARTWORK MODAL
// --------------------
const ArtworkModal = ({ artwork, onClose }) => {
  const descriptions = {
    Fragments:
      "An exploration of memory, disconnection, and fragmented identity.",
    404: "A metaphor for absence and loss in digital existence.",
    Home: "A reflection on belonging and digital nostalgia.",
    "Cyber Love":
      "An emotional dialogue between human intimacy and artificial companionship.",
    Sea: "Fluidity and transformation — the self in constant motion.",
    Cancelled: "Commentary on cancel culture and collective morality online.",
    Digital: "Examining how the virtual reshapes personal authenticity.",
    Muse: "The act of worship and the self as spectacle in the digital age.",
  };

  return (
    <div
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: "800px",
        background: "rgba(255, 255, 255, 0.93)",
        color: "#1c1c1c",
        padding: "40px",
        borderRadius: "20px",
        boxShadow: "0 8px 40px rgba(0,0,0,0.3)",
        zIndex: 20,
        fontFamily: "'Inter','Helvetica Neue',Helvetica,Arial,sans-serif",
        backdropFilter: "blur(8px)",
        display: "flex",
        gap: "32px",
        alignItems: "center",
      }}
    >
      <img
        src={Close}
        alt="Close"
        onClick={onClose}
        style={{
          position: "absolute",
          top: "20px",
          right: "20px",
          width: "28px",
          height: "28px",
          cursor: "pointer",
          filter: "invert(0)",
        }}
      />
      <div
        style={{
          flex: "0 0 45%",
          height: "300px",
          borderRadius: "14px",
          overflow: "hidden",
          backgroundColor: "#eee",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <img
          src={`/artworks/${artwork}.jpg`}
          alt={artwork}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>

      <div style={{ flex: 1, textAlign: "left" }}>
        <h2 style={{ fontSize: "1.8rem", fontWeight: 700, marginBottom: 16 }}>
          {artwork}
        </h2>
        <p style={{ fontSize: "1rem", lineHeight: 1.6, color: "#333" }}>
          {descriptions[artwork] ||
            "An introspective exploration of technology and identity."}
        </p>
      </div>
    </div>
  );
};

// --------------------
// SCENE COMPONENT
// --------------------
const Scene = ({ isPaused, onArtworkSelect }) => {
  const landscape = useClonedGLTF("/main.glb");
  const mask = useClonedGLTF("/mask.glb");
  const icosphere = useClonedGLTF("/icosphere.glb");
  const spheres1 = useClonedGLTF("/sphere1.glb");
  const spheres2 = useClonedGLTF("/sphere2.glb");
  const arch = useClonedGLTF("/arch.glb");
  const cube = useClonedGLTF("/cube.glb");
  const art1 = useClonedGLTF("/fragments.glb");
  const art2 = useClonedGLTF("/404.glb");
  const art3 = useClonedGLTF("/home.glb");
  const art4 = useClonedGLTF("/cyberlove.glb");
  const art5 = useClonedGLTF("/sea.glb");
  const art6 = useClonedGLTF("/cancelled.glb");
  const art7 = useClonedGLTF("/digi.glb");
  const art8 = useClonedGLTF("/muse.glb");

  const icosphereStatic = useMemo(() => icosphere.clone(), [icosphere]);
  const spheres1Static = useMemo(() => spheres1.clone(), [spheres1]);
  const spheres2Static = useMemo(() => spheres2.clone(), [spheres2]);
  const hoverMeshRef = useRef(null);
  const [hoveredLabel, setHoveredLabel] = useState(null); // 🔧 NEW (hover tracking)

  useFrame(() => {
    if (hoverMeshRef.current) {
      const scale = 1 + Math.sin(Date.now() * 0.003) * 0.05;
      hoverMeshRef.current.scale.set(scale, scale, scale);
    }
  });

  // --- Material setup (unchanged) ---
  useEffect(() => {
    const makeTransparent = (object, color, opacity = 0.8) => {
      object.traverse((child) => {
        if (child.isMesh) {
          child.material = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(color),
            transparent: true,
            opacity,
            transmission: 1,
            thickness: 6,
            roughness: 0,
            metalness: 0,
            clearcoat: 2,
            clearcoatRoughness: 0.1,
            envMapIntensity: 5,
          });
        }
      });
    };
    makeTransparent(mask, "#d5dc6f", 0.9);
    makeTransparent(spheres1, "#d1ffda", 0.9);
    makeTransparent(spheres2, "#ffcd97", 0.9);
    makeTransparent(arch, "#8295e2", 0.9);
    makeTransparent(cube, "#44ffdd", 0.9);
    makeTransparent(icosphere, "#fff5b1", 0.9);
    makeTransparent(icosphereStatic, "#d6b9ff", 0.9);
    makeTransparent(spheres1Static, "#8affc1", 0.9);
    makeTransparent(spheres2Static, "#ffcdb3", 0.9);
  }, [
    mask,
    spheres1,
    spheres2,
    arch,
    cube,
    icosphere,
    icosphereStatic,
    spheres1Static,
    spheres2Static,
  ]);

  // --- Floating animations (unchanged) ---
  const randomDirections = useMemo(() => {
    const randVec = () =>
      new THREE.Vector3(
        (Math.random() - 0.5) * 0.8,
        0,
        (Math.random() - 0.5) * 0.8
      );
    return {
      cube: randVec(),
      icosphere: randVec(),
      spheres1: randVec(),
      spheres2: randVec(),
    };
  }, []);
  const randomOffsets = useMemo(
    () => ({
      cube: Math.random() * Math.PI * 2,
      icosphere: Math.random() * Math.PI * 2,
      spheres1: Math.random() * Math.PI * 2,
      spheres2: Math.random() * Math.PI * 2,
    }),
    []
  );
  const randomSpeeds = useMemo(
    () => ({
      cube: 0.4 + Math.random() * 0.4,
      icosphere: 0.5 + Math.random() * 0.3,
      spheres1: 0.6 + Math.random() * 0.3,
      spheres2: 0.7 + Math.random() * 0.3,
    }),
    []
  );
  const timeRef = useRef(0);
  const baseMaskY = useRef(null);

  useFrame((_, delta) => {
    if (isPaused) return;
    timeRef.current += delta;
    const scaleAmplitude = 0.02;
    const rotationSpeed = 0.15;
    const baseHeight = 0.5;
    const animateObject = (object, key) => {
      if (!object) return;
      const t = timeRef.current * randomSpeeds[key] + randomOffsets[key];
      const dir = randomDirections[key];
      object.position.x = Math.sin(t) * dir.x * 2.5;
      object.position.z = Math.cos(t * 1.1) * dir.z * 2.5;
      object.position.y = baseHeight;
      const scalePulse = 1 + Math.sin(t * 1.3) * scaleAmplitude;
      object.scale.set(scalePulse, scalePulse, scalePulse);
      object.rotation.y += rotationSpeed * delta * (dir.x + 1);
      object.rotation.z += rotationSpeed * delta * (dir.z + 1);
    };
    animateObject(icosphere, "icosphere");
    animateObject(cube, "cube");
    animateObject(spheres1, "spheres1");
    animateObject(spheres2, "spheres2");
    if (mask) {
      if (baseMaskY.current === null) baseMaskY.current = mask.position.y;
      const t = timeRef.current;
      const floatY = Math.sin(t) * 0.4;
      const scalePulse = 1 + Math.sin(t * 2.0) * 0.05;
      mask.position.y = baseMaskY.current + floatY;
      mask.scale.set(scalePulse, scalePulse, scalePulse);
    }
  });

  // --- Interaction boxes ---
  const interactionItems = useMemo(
    () => [
      { label: "Fragments", object: art1 },
      { label: "404", object: art2 },
      { label: "Home", object: art3 },
      { label: "Cyber Love", object: art4 },
      { label: "Sea", object: art5 },
      { label: "Cancelled", object: art6 },
      { label: "Digital", object: art7 },
      { label: "Muse", object: art8 },
    ],
    [art1, art2, art3, art4, art5, art6, art7, art8]
  );

  const boxes = useMemo(() => {
    const tmpBox = new THREE.Box3();
    const tmpCenter = new THREE.Vector3();
    const tmpSize = new THREE.Vector3();
    return interactionItems.map(({ label, object }) => {
      if (!object) return null;
      tmpBox.setFromObject(object);
      tmpBox.getCenter(tmpCenter);
      tmpBox.getSize(tmpSize);
      const pad = 0.15;
      const size = {
        x: Math.max(tmpSize.x, 0.2) + pad,
        y: Math.max(tmpSize.y, 0.2) + pad,
        z: Math.max(tmpSize.z, 0.2) + pad,
      };
      return { label, position: tmpCenter.clone(), size };
    });
  }, [interactionItems]);

  // --- Render scene ---
  return (
    <>
      <primitive object={icosphereStatic} />
      <primitive object={spheres1Static} />
      <primitive object={spheres2Static} />
      <primitive object={landscape} />
      <primitive object={mask} />
      <primitive object={spheres1} />
      <primitive object={spheres2} />
      <primitive object={arch} />
      <primitive object={cube} />
      <primitive object={icosphere} />

      {/* ✅ Artworks — now clickable directly on model surfaces */}
      <group onClick={() => onArtworkSelect && onArtworkSelect("Fragments")}>
        <primitive object={art1} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("404")}>
        <primitive object={art2} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Home")}>
        <primitive object={art3} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Cyber Love")}>
        <primitive object={art4} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Sea")}>
        <primitive object={art5} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Cancelled")}>
        <primitive object={art6} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Digital")}>
        <primitive object={art7} />
      </group>

      <group onClick={() => onArtworkSelect && onArtworkSelect("Muse")}>
        <primitive object={art8} />
      </group>

      {/* 🔧 Cube outlines */}
      {boxes.map((b, i) => {
        if (!b) return null;

        const { x, y, z } = b.size;
        const hx = x / 2,
          hy = y / 2,
          hz = z / 2;

        const v = [
          [-hx, -hy, -hz],
          [hx, -hy, -hz],
          [hx, hy, -hz],
          [-hx, hy, -hz],
          [-hx, -hy, hz],
          [hx, -hy, hz],
          [hx, hy, hz],
          [-hx, hy, hz],
        ];

        const edges = [
          [v[0], v[1]],
          [v[1], v[2]],
          [v[2], v[3]],
          [v[3], v[0]],
          [v[4], v[5]],
          [v[5], v[6]],
          [v[6], v[7]],
          [v[7], v[4]],
          [v[0], v[4]],
          [v[1], v[5]],
          [v[2], v[6]],
          [v[3], v[7]],
        ];

        return (
          <group
            key={b.label + i}
            position={b.position}
            onPointerOver={() => setHoveredLabel(b.label)}
            onPointerOut={() => setHoveredLabel(null)}
            onClick={() => onArtworkSelect && onArtworkSelect(b.label)}
          >
            {edges.map((pair, idx) => (
              <Line
                key={idx}
                points={pair}
                color={hoveredLabel === b.label ? "#00eaff" : "#ffffff"}
                lineWidth={hoveredLabel === b.label ? 4 : 1}
                transparent
                opacity={1}
              />
            ))}
          </group>
        );
      })}
    </>
  );
};
// --------------------
// CAMERA CONTROLLER (WITH GALLERY BOUNDS)
// --------------------
const CameraController = () => {
  const { camera } = useThree();
  const keys = useRef({});
  const target = useRef(camera.position.clone());
  const moveSpeed = 0.08;
  const lerpSpeed = 0.1;

  // Define your custom gallery bounds
  const bounds = {
    minX: 2.63, // back edge (adjust later if you mean something else)
    maxX: 30, // far side wall
    minZ: -16, // right-most area
    maxZ: 16.99, // left-most area
    //minFrontZ: -3.08, // front wall (cannot move beyond)
  };
  console.log(
    "Camera:",
    camera.position.x.toFixed(2),
    camera.position.z.toFixed(2)
  );

  // Track keys
  useEffect(() => {
    const handleKeyDown = (e) => (keys.current[e.key.toLowerCase()] = true);
    const handleKeyUp = (e) => (keys.current[e.key.toLowerCase()] = false);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Scroll zoom (still allowed)
  useEffect(() => {
    const handleScroll = (e) => {
      target.current.z += e.deltaY * 0.002;
      // Clamp scroll so it doesn’t go past front/back
      target.current.z = Math.min(
        Math.max(target.current.z, bounds.minZ),
        bounds.maxZ
      );
    };
    window.addEventListener("wheel", handleScroll);
    return () => window.removeEventListener("wheel", handleScroll);
  }, []);

  useFrame(() => {
    const move = new THREE.Vector3();

    // Movement mapping (unchanged)
    if (keys.current["w"] || keys.current["arrowup"]) move.x -= moveSpeed; // forward
    if (keys.current["s"] || keys.current["arrowdown"]) move.x += moveSpeed; // back
    if (keys.current["a"] || keys.current["arrowleft"]) move.z += moveSpeed; // left
    if (keys.current["d"] || keys.current["arrowright"]) move.z -= moveSpeed; // right

    target.current.add(move);

    // ✅ Clamp correctly:
    // X limits = front/back walls
    target.current.x = THREE.MathUtils.clamp(
      target.current.x,
      bounds.minX,
      bounds.maxX
    );

    // Z limits = left/right walls
    target.current.z = THREE.MathUtils.clamp(
      target.current.z,
      bounds.minZ,
      bounds.maxZ
    );

    camera.position.lerp(target.current, lerpSpeed);
    camera.lookAt(0, 1.5, 0);
  });

  return null;
};
// --------------------
// FIREFLIES
// --------------------
const Fireflies = ({ count = 400, area = 50, isPaused }) => {
  const pointsRef = useRef();
  const positions = useMemo(() => {
    const pos = [];
    for (let i = 0; i < count; i++) {
      pos.push(
        (Math.random() - 0.5) * area,
        Math.random() * 8 + 0.5,
        (Math.random() - 0.5) * area
      );
    }
    return new Float32Array(pos);
  }, [count, area]);

  const speeds = useMemo(
    () => Float32Array.from({ length: count }, () => Math.random() * 0.8 + 0.2),
    [count]
  );

  useFrame(({ clock }) => {
    if (isPaused) return;
    const t = clock.getElapsedTime();
    if (pointsRef.current) {
      const mat = pointsRef.current.material;
      mat.opacity = 0.7 + Math.sin(t * 5.0) * 0.3;
      pointsRef.current.rotation.y += 0.0008;
      const pos = pointsRef.current.geometry.attributes.position.array;
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] += Math.sin(t * speeds[i]) * 0.005;
      }
      pointsRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={positions}
          count={positions.length / 3}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.06}
        color={"#b8fff9"}
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
};

// --------------------
// INFO MODAL (SVG TABLET CENTERED + OFFSET CLOSE BUTTON)
// --------------------
const InfoModal = ({ onClose }) => {
  // You can tweak these values to adjust size or position easily
  const [size, setSize] = useState({ width: 1300, height: "auto" });
  const [position, setPosition] = useState({ top: "50%", left: "50%" });
  const [zooming, setZooming] = useState(false);

  useEffect(() => {
    setZooming(true);
    const timer = setTimeout(() => setZooming(false), 1000); // 🕒 matches your statue transition duration
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        top: position.top,
        left: position.left,
        transform: "translate(-50%, -50%)",
        zIndex: 30,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        borderRadius: "20px",
        padding: "20px",
      }}
    >
      {/* ❌ Close Button (moved slightly to the right of the tablet) */}
      <img
        src={Close}
        alt="Close"
        onClick={onClose}
        style={{
          position: "absolute",
          top: "0%",
          right: "600px", // ✅ offset from the InfoTablet, not over it
          transform: "translateY(-50%)",
          width: "140px",
          height: "140px",
          cursor: "pointer",
          filter: "drop-shadow(0 0 8px rgba(255,255,255,0.8))",
          transition: "transform 0.2s ease",
        }}
        onMouseEnter={(e) =>
          (e.currentTarget.style.transform = "translateY(-50%) scale(1.15)")
        }
        onMouseLeave={(e) =>
          (e.currentTarget.style.transform = "translateY(-50%) scale(1.0)")
        }
      />

      {/* 🖼 Info Tablet Image */}
      <img
        src={InfoTablet}
        alt="Information Tablet"
        style={{
          width: size.width,
          height: size.height,
          objectFit: "contain",
          filter: "drop-shadow(0 0 25px rgba(255, 255, 255, 0.25))",
          transform: zooming ? "scale(1.05)" : "scale(1)",
          transition: "transform 1s ease-in-out, filter 0.6s ease",
        }}
      />
    </div>
  );
};

// --------------------
// BLUR OVERLAY
// --------------------
const BlurOverlay = ({ isPaused }) => (
  <div
    style={{
      position: "absolute",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      backdropFilter: isPaused ? "blur(0px)" : "none",
      pointerEvents: isPaused ? "auto" : "none",
      transition: "backdrop-filter 0.4s ease, background 0.4s ease",
      background: isPaused ? "rgba(0, 0, 0, 0)" : "transparent",
      zIndex: 5,
    }}
  />
);

// --------------------
// ICON OVERLAY
// --------------------
const UIOverlay = ({
  audioOn,
  handleAudioToggle,
  isPaused,
  handlePauseToggle,
  handleInfoToggle,
}) => {
  const [hovered, setHovered] = useState(null);

  const icons = [
    { src: Info, alt: "Information", onClick: handleInfoToggle, size: 100 },
    {
      src: audioOn ? AudioOn : AudioOff,
      alt: audioOn ? "Music On" : "Music Off",
      onClick: handleAudioToggle,
      size: 50,
    },
    {
      src: isPaused ? Play : Pause,
      alt: isPaused ? "Play" : "Pause",
      onClick: handlePauseToggle,
      size: 50,
    },
    {
      src: Exit,
      alt: "Exit",
      onClick: () => {
        document.body.style.transition = "opacity 0.6s ease";
        document.body.style.opacity = 0;
        setTimeout(() => window.location.reload(), 600);
      },
      size: 80,
    },
  ];

  return (
    <div
      style={{
        position: "absolute",
        top: "20px",
        right: "40px",
        display: "flex",
        alignItems: "center",
        gap: "16px",
        zIndex: 12,
      }}
    >
      {icons.map((icon, i) => (
        <div
          key={i}
          style={{
            position: "relative",
            width: icon.size,
            height: icon.size,
            display: "grid",
            placeItems: "center",
          }}
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(null)}
        >
          <img
            src={icon.src}
            alt={icon.alt}
            onClick={icon.onClick}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              cursor: "pointer",
              filter:
                "drop-shadow(0 0 6px rgba(255,255,255,0.7)) brightness(1.1)",
              transition: "transform 0.2s ease",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.transform = "scale(1.1)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.transform = "scale(1.0)")
            }
          />
        </div>
      ))}
    </div>
  );
};

// --------------------
// WATER
// --------------------
const WaterPlane = ({ isPaused }) => {
  const waterRef = useRef();
  const waterNormals = useLoader(THREE.TextureLoader, "/waternormals.jpg");
  useEffect(() => {
    waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
    waterNormals.repeat.set(6, 6);
  }, [waterNormals]);

  const water = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(80, 80, 512, 512);
    const instance = new Water(geometry, {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals,
      sunDirection: new THREE.Vector3(0.5, 1, 0.3).normalize(),
      sunColor: new THREE.Color("#c0b764"),
      waterColor: new THREE.Color("#0b2f56"),
      distortionScale: 1.2,
      fog: false,
      reflectivity: 0.65,
    });
    instance.material.uniforms.time = { value: 0 };
    return instance;
  }, [waterNormals]);

  useFrame((_, delta) => {
    if (!isPaused && water.material.uniforms.time)
      water.material.uniforms.time.value += delta * 0.5;
  });

  return (
    <primitive
      ref={waterRef}
      object={water}
      rotation-x={-Math.PI / 2}
      position={[0, 0, 0]}
    />
  );
};

// --------------------
// EXPERIENCE WRAPPER
// --------------------
const Experience = () => {
  const [showIntro, setShowIntro] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState(null);
  const [audioOn, setAudioOn] = useState(false);
  const [isNight, setIsNight] = useState(false); // 🌞 day/night mode
  const audioRef = useRef(null);

  // ✅ SINGLETON AUDIO LOGIC — fully stable version
  useEffect(() => {
    if (!globalAudio) {
      globalAudio = new Audio("/audio/ES_Martinis and Sunsets - DEX 1200.mp3");
      globalAudio.loop = true;
      globalAudio.volume = 0.2;
    }
    audioRef.current = globalAudio;

    // ✅ Automatically recover if browser suspends or loses context
    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        audioRef.current?.paused === false
      ) {
        audioRef.current.play().catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (globalAudio) globalAudio.pause();
    };
  }, []); // 👈 proper closing bracket and dependency array

  const startAudio = async () => {
    try {
      await globalAudio.play();
      setAudioOn(true);
    } catch (err) {
      console.warn("User gesture required to start audio:", err);
    }
  };

  const handlePauseToggle = () => {
    setIsPaused((prev) => !prev);
  };

  const handleExplore = () => {
    setShowIntro(false);
    if (audioRef.current) {
      audioRef.current
        .play()
        .then(() => setAudioOn(true))
        .catch((err) => console.warn("User gesture blocked autoplay:", err));
    }
  };

  const handleAudioToggle = async () => {
    try {
      // ✅ Always reference the same audio instance React knows about
      let audio = audioRef.current;

      // If somehow missing (e.g. after hot reload), rebuild it
      if (!audio) {
        globalAudio = new Audio(
          "/audio/ES_Martinis and Sunsets - DEX 1200.mp3"
        );
        globalAudio.loop = true;
        globalAudio.volume = 0.2;
        audioRef.current = globalAudio;
        audio = globalAudio;
      }

      if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          await playPromise;
          setAudioOn(true);
        }
      } else {
        audio.pause();
        setAudioOn(false);
      }
    } catch (err) {
      console.warn("Audio toggle failed:", err);

      // ✅ Recovery if the browser fully killed or reset the audio context
      try {
        globalAudio = new Audio(
          "/audio/ES_Martinis and Sunsets - DEX 1200.mp3"
        );
        globalAudio.loop = true;
        globalAudio.volume = 0.2;
        audioRef.current = globalAudio;
        await globalAudio.play();
        setAudioOn(true);
      } catch (innerErr) {
        console.error("Audio recovery failed:", innerErr);
        setAudioOn(false);
      }
    }
  };
  const handleArtworkSelect = (label) => {
    setSelectedArtwork(label);
    setIsPaused(true);
  };

  const closeArtwork = () => {
    setSelectedArtwork(null);
    setIsPaused(false);
  };
  return (
    <>
      <Canvas
        style={{ width: "100vw", height: "100vh" }}
        camera={{
          position: [
            27.839999999999748, 3.539999999999999, -3.0831151672005683,
          ],
          fov: 60,
        }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.6,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
      >
        <Suspense fallback={null}>
          <ambientLight intensity={1} />
          <directionalLight position={[5, 6, 8]} intensity={1} />

          <Environment
            background
            files="/Cubemap/qwantani_moonrise_puresky_1k.hdr"
          />

          <Scene isPaused={isPaused} onArtworkSelect={handleArtworkSelect} />
          <Fireflies count={600} area={70} isPaused={isPaused} />
          <WaterPlane isPaused={isPaused} />
          <CameraController />
          <OrbitControls enabled={!isPaused} />
        </Suspense>
      </Canvas>

      <BlurOverlay isPaused={isPaused} />
      <UIOverlay
        audioOn={audioOn}
        handleAudioToggle={handleAudioToggle}
        isPaused={isPaused}
        handlePauseToggle={handlePauseToggle}
        handleInfoToggle={() => setShowInfo(true)}
      />

      {selectedArtwork && (
        <ArtworkModal artwork={selectedArtwork} onClose={closeArtwork} />
      )}

      {showInfo && <InfoModal onClose={() => setShowInfo(false)} />}
      {showIntro && <IntroOverlay onExplore={handleExplore} />}
    </>
  );
};

export default Experience;
