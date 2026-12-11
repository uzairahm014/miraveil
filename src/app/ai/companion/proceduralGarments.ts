import * as THREE from "three";

type VrmLike = {
  scene: THREE.Object3D;
  humanoid?: {
    getNormalizedBoneNode: (name: string) => THREE.Object3D | null;
  };
};

export type ProceduralGarments = {
  jeans: THREE.Mesh[];
  cargo: THREE.Mesh[];
  slip: THREE.Mesh[];
  jacket: THREE.Mesh[];
  cardigan: THREE.Mesh[];
  tee: THREE.Mesh[];
  shoes: THREE.Mesh[];
};

const UP = new THREE.Vector3(0, 1, 0);

function fabricTexture(base: string, weave: "denim" | "twill" | "satin" | "leather" | "knit"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = base;
    context.fillRect(0, 0, 128, 128);
    for (let index = 0; index < 900; index++) {
      const alpha = 0.025 + Math.random() * 0.05;
      context.fillStyle = `rgba(255,255,255,${alpha})`;
      context.fillRect(Math.random() * 128, Math.random() * 128, 1, 1);
    }
    context.strokeStyle = "rgba(0,0,0,0.12)";
    context.lineWidth = 1;
    for (let line = 0; line < 128; line += weave === "knit" ? 5 : 4) {
      context.beginPath();
      if (weave === "twill") {
        context.moveTo(0, line);
        context.lineTo(128, line + 24);
      } else if (weave === "satin") {
        context.moveTo(0, line);
        context.lineTo(128, line);
      } else if (weave === "leather") {
        context.moveTo(line, 0);
        context.lineTo(line + 6, 128);
      } else {
        context.moveTo(line, 0);
        context.lineTo(line, 128);
      }
      context.stroke();
    }
    if (weave === "satin") {
      const shine = context.createLinearGradient(0, 0, 128, 128);
      shine.addColorStop(0, "rgba(255,255,255,0.18)");
      shine.addColorStop(0.45, "rgba(255,255,255,0)");
      shine.addColorStop(1, "rgba(255,255,255,0.1)");
      context.fillStyle = shine;
      context.fillRect(0, 0, 128, 128);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = 4;
  return texture;
}

function material(color: number, roughness: number, metalness = 0, map?: THREE.Texture): THREE.MeshStandardMaterial {
  const params: THREE.MeshStandardMaterialParameters = { color: map ? 0xffffff : color, roughness, metalness };
  if (map) params.map = map;
  return new THREE.MeshStandardMaterial(params);
}

function cylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radiusTop: number,
  radiusBottom: number,
  mat: THREE.Material,
  radial = 24,
): THREE.Mesh {
  const direction = b.clone().sub(a);
  const length = Math.max(0.01, direction.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, length, radial, 1, false), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function sphereAt(point: THREE.Vector3, radius: number, mat: THREE.Material, scale = new THREE.Vector3(1, 1, 1)): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), mat);
  mesh.position.copy(point);
  mesh.scale.copy(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function boxAt(point: THREE.Vector3, size: THREE.Vector3, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), mat);
  mesh.position.copy(point);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function ringAt(point: THREE.Vector3, radius: number, tube: number, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 32), mat);
  mesh.position.copy(point);
  mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Builds the five garments that the source GLBs cannot fit across avatars.
 * Every piece is made from the selected avatar's own rest bones and attached
 * to those bones, so it follows the body instead of tearing at the joints.
 */
export function buildProceduralGarments(vrm: VrmLike, scene: THREE.Scene): ProceduralGarments {
  const bone = (name: string) => vrm.humanoid?.getNormalizedBoneNode(name) ?? null;
  const point = (name: string) => {
    const node = bone(name);
    if (!node) return null;
    const out = new THREE.Vector3();
    node.getWorldPosition(out);
    return out;
  };
  const attach = (mesh: THREE.Mesh, node: THREE.Object3D | null) => {
    if (!node) return;
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    node.attach(mesh);
  };

  const denim = material(0x2b3a55, 0.86, 0, fabricTexture("#2b3a55", "denim"));
  const denimSeam = material(0x8a7a5a, 0.7);
  const cargo = material(0x6b5a3e, 0.9, 0, fabricTexture("#6b5a3e", "twill"));
  const cargoSeam = material(0x3d3326, 0.8);
  const satin = material(0x7a2f4a, 0.32, 0.08, fabricTexture("#7a2f4a", "satin"));
  const satinTrim = material(0x3a1424, 0.4);
  const leather = material(0x2a1f2e, 0.42, 0.05, fabricTexture("#2a1f2e", "leather"));
  const leatherTrim = material(0x171018, 0.5);
  const knit = material(0x3a2a4a, 0.96, 0, fabricTexture("#3a2a4a", "knit"));
  const knitTrim = material(0x241a30, 0.9);
  const teeCloth = material(0x2b2436, 0.94, 0, fabricTexture("#2b2436", "knit"));
  const teeTrim = material(0x17121f, 0.9);
  const underlayer = material(0x141018, 0.95);
  const shoe = material(0x1a1720, 0.55);
  const sole = material(0x0c0b10, 0.8);

  const hips = bone("hips");
  const spine = bone("spine");
  const chest = bone("chest");
  const upperChest = bone("upperChest");
  const leftUpperLeg = bone("leftUpperLeg");
  const leftLowerLeg = bone("leftLowerLeg");
  const leftFoot = bone("leftFoot");
  const rightUpperLeg = bone("rightUpperLeg");
  const rightLowerLeg = bone("rightLowerLeg");
  const rightFoot = bone("rightFoot");
  const leftUpperArm = bone("leftUpperArm");
  const leftLowerArm = bone("leftLowerArm");
  const rightUpperArm = bone("rightUpperArm");
  const rightLowerArm = bone("rightLowerArm");
  const leftShoulder = bone("leftShoulder");
  const rightShoulder = bone("rightShoulder");

  const hip = point("hips");
  const spinePoint = point("spine");
  const chestPoint = point("chest");
  const upperChestPoint = point("upperChest");
  const leftHip = point("leftUpperLeg");
  const leftKnee = point("leftLowerLeg");
  const leftAnkle = point("leftFoot");
  const rightHip = point("rightUpperLeg");
  const rightKnee = point("rightLowerLeg");
  const rightAnkle = point("rightFoot");
  const leftElbow = point("leftLowerArm");
  const rightElbow = point("rightLowerArm");
  const leftWrist = point("leftHand");
  const rightWrist = point("rightHand");
  const leftShoulderPoint = point("leftUpperArm");
  const rightShoulderPoint = point("rightUpperArm");

  const jeans: THREE.Mesh[] = [];
  const cargoPieces: THREE.Mesh[] = [];
  const slip: THREE.Mesh[] = [];
  const jacket: THREE.Mesh[] = [];
  const cardigan: THREE.Mesh[] = [];
  const tee: THREE.Mesh[] = [];
  const shoes: THREE.Mesh[] = [];

  const buildTrousers = (target: THREE.Mesh[], cloth: THREE.Material, seam: THREE.Material, cargoStyle: boolean) => {
    if (hip) {
      // A high, solid hip panel covers the avatar's own skirt and closes the
      // waistband, so no base-layer fringe shows through the trousers.
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.24, 28, 1, true), cloth);
      waist.position.copy(hip);
      waist.position.y -= 0.04;
      waist.castShadow = true;
      waist.receiveShadow = true;
      waist.frustumCulled = false;
      attach(waist, hips);
      target.push(waist);
      const belt = ringAt(hip.clone().add(new THREE.Vector3(0, 0.085, 0)), 0.175, 0.014, seam);
      attach(belt, hips);
      target.push(belt);
      const crotch = sphereAt(hip.clone().add(new THREE.Vector3(0, -0.02, 0.01)), 0.115, cloth, new THREE.Vector3(1, 0.55, 0.82));
      attach(crotch, hips);
      target.push(crotch);
      const gusset = sphereAt(hip.clone().add(new THREE.Vector3(0, -0.09, 0.005)), 0.14, cloth, new THREE.Vector3(1, 0.7, 0.9));
      attach(gusset, hips);
      target.push(gusset);
      const lowerGusset = sphereAt(hip.clone().add(new THREE.Vector3(0, -0.18, 0.04)), 0.13, cloth, new THREE.Vector3(1.05, 0.85, 0.9));
      attach(lowerGusset, hips);
      target.push(lowerGusset);
      const crotchUnderlayer = sphereAt(hip.clone().add(new THREE.Vector3(0, -0.18, -0.03)), 0.1, underlayer, new THREE.Vector3(1, 0.95, 0.9));
      attach(crotchUnderlayer, hips);
      target.push(crotchUnderlayer);
    }
    const leg = (
      top: THREE.Vector3 | null,
      knee: THREE.Vector3 | null,
      ankle: THREE.Vector3 | null,
      upper: THREE.Object3D | null,
      lower: THREE.Object3D | null,
      side: number,
    ) => {
      if (!top || !knee || !ankle) return;
      const thigh = cylinderBetween(top, knee, 0.105, 0.078, cloth, 28);
      attach(thigh, upper);
      target.push(thigh);
      const calf = cylinderBetween(knee, ankle, 0.078, 0.058, cloth, 28);
      attach(calf, lower);
      target.push(calf);
      const kneeCap = sphereAt(knee, 0.082, cloth, new THREE.Vector3(1, 0.85, 1));
      attach(kneeCap, lower);
      target.push(kneeCap);
      const cuff = cylinderBetween(ankle.clone().add(new THREE.Vector3(0, 0.055, 0)), ankle, 0.062, 0.058, seam, 24);
      attach(cuff, lower);
      target.push(cuff);
      const seamLine = cylinderBetween(
        top.clone().add(new THREE.Vector3(side * 0.075, -0.02, 0.02)),
        knee.clone().add(new THREE.Vector3(side * 0.055, 0.02, 0.02)),
        0.006,
        0.006,
        seam,
        8,
      );
      attach(seamLine, upper);
      target.push(seamLine);
      if (cargoStyle) {
        const pocket = boxAt(
          knee.clone().lerp(top, 0.35).add(new THREE.Vector3(side * 0.085, 0, 0.01)),
          new THREE.Vector3(0.045, 0.12, 0.09),
          seam,
        );
        attach(pocket, upper);
        target.push(pocket);
        const flap = boxAt(
          knee.clone().lerp(top, 0.35).add(new THREE.Vector3(side * 0.11, 0.055, 0.01)),
          new THREE.Vector3(0.012, 0.035, 0.095),
          cloth,
        );
        attach(flap, upper);
        target.push(flap);
      } else {
        const pocket = boxAt(
          knee.clone().lerp(top, 0.22).add(new THREE.Vector3(side * 0.075, 0, 0.02)),
          new THREE.Vector3(0.012, 0.08, 0.07),
          seam,
        );
        attach(pocket, upper);
        target.push(pocket);
      }
    };
    leg(leftHip, leftKnee, leftAnkle, leftUpperLeg, leftLowerLeg, -1);
    leg(rightHip, rightKnee, rightAnkle, rightUpperLeg, rightLowerLeg, 1);
  };

  buildTrousers(jeans, denim, denimSeam, false);
  buildTrousers(cargoPieces, cargo, cargoSeam, true);

  // Satin slip: fitted bodice, flared skirt, thin straps and a clean hem.
  if (chestPoint && spinePoint && hip) {
    const bodiceTop = upperChestPoint ?? chestPoint;
    const bodice = cylinderBetween(bodiceTop, spinePoint, 0.18, 0.15, satin, 32);
    attach(bodice, chest);
    slip.push(bodice);
    const waist = ringAt(spinePoint, 0.12, 0.012, satinTrim);
    attach(waist, spine);
    slip.push(waist);
    const skirtTop = spinePoint.clone();
    const skirtBottom = hip.clone().add(new THREE.Vector3(0, -0.34, 0));
    const skirt = cylinderBetween(skirtTop, skirtBottom, 0.12, 0.2, satin, 32);
    attach(skirt, hips);
    slip.push(skirt);
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 32, 1, true), satinTrim);
    hem.position.copy(skirtBottom);
    hem.castShadow = true;
    hem.receiveShadow = true;
    hem.frustumCulled = false;
    attach(hem, hips);
    slip.push(hem);
    for (const side of [-1, 1]) {
      const shoulder = point(side < 0 ? "leftUpperArm" : "rightUpperArm");
      if (!shoulder) continue;
      const strap = cylinderBetween(
        chestPoint.clone().add(new THREE.Vector3(side * 0.075, 0.02, 0.035)),
        shoulder.clone().add(new THREE.Vector3(side * 0.02, 0.02, 0.01)),
        0.008,
        0.008,
        satinTrim,
        8,
      );
      attach(strap, chest);
      slip.push(strap);
    }
  }

  const buildOuterwear = (target: THREE.Mesh[], cloth: THREE.Material, trim: THREE.Material, long: boolean) => {
    if (!hip || !spinePoint || !chestPoint || !upperChestPoint) return;
    const bottom = long ? hip.clone().add(new THREE.Vector3(0, -0.22, 0)) : hip.clone().add(new THREE.Vector3(0, -0.08, 0));
    const lower = cylinderBetween(bottom, spinePoint, long ? 0.17 : 0.16, 0.15, cloth, 32);
    attach(lower, spine);
    target.push(lower);
    const upper = cylinderBetween(spinePoint, upperChestPoint, 0.15, 0.14, cloth, 32);
    attach(upper, chest);
    target.push(upper);
    const collar = ringAt(upperChestPoint.clone().add(new THREE.Vector3(0, 0.015, 0)), 0.105, 0.018, trim);
    attach(collar, chest);
    target.push(collar);
    const zip = boxAt(chestPoint.clone().add(new THREE.Vector3(0, 0.02, 0.145)), new THREE.Vector3(0.018, 0.3, 0.012), trim);
    attach(zip, chest);
    target.push(zip);
    const hem = ringAt(bottom, long ? 0.17 : 0.16, 0.014, trim);
    attach(hem, spine);
    target.push(hem);
    for (const side of [-1, 1]) {
      const lapel = boxAt(
        chestPoint.clone().add(new THREE.Vector3(side * 0.06, 0.04, 0.145)),
        new THREE.Vector3(0.07, 0.2, 0.014),
        trim,
      );
      lapel.rotation.z = side * 0.28;
      attach(lapel, chest);
      target.push(lapel);
    }
    for (const side of [-1, 1]) {
      const shoulder = side < 0 ? leftShoulderPoint : rightShoulderPoint;
      const elbow = side < 0 ? leftElbow : rightElbow;
      const wrist = side < 0 ? leftWrist : rightWrist;
      const upperArm = side < 0 ? leftUpperArm : rightUpperArm;
      const lowerArm = side < 0 ? leftLowerArm : rightLowerArm;
      if (shoulder && elbow) {
        const sleeve = cylinderBetween(shoulder, elbow, 0.055, 0.047, cloth, 24);
        attach(sleeve, upperArm);
        target.push(sleeve);
        const cap = sphereAt(shoulder, 0.068, cloth, new THREE.Vector3(1, 0.85, 1));
        attach(cap, upperArm);
        target.push(cap);
      }
      if (elbow && wrist) {
        const sleeve = cylinderBetween(elbow, wrist, 0.047, 0.042, cloth, 24);
        attach(sleeve, lowerArm);
        target.push(sleeve);
      }
      if (long && hip) {
        const button = sphereAt(
          chestPoint.clone().add(new THREE.Vector3(side * 0.055, -0.02, 0.145)),
          0.012,
          trim,
        );
        attach(button, chest);
        target.push(button);
      }
    }
  };

  buildOuterwear(jacket, leather, leatherTrim, false);
  buildOuterwear(cardigan, knit, knitTrim, true);

  // A fitted neutral top for bottom-only outfits. It replaces the avatar's
  // baked top and skirt, so no base-layer fringe can show over the trousers.
  if (hip && spinePoint && upperChestPoint) {
    const lower = cylinderBetween(hip.clone().add(new THREE.Vector3(0, 0.02, 0)), spinePoint, 0.18, 0.155, teeCloth, 32);
    attach(lower, spine);
    tee.push(lower);
    const upper = cylinderBetween(spinePoint, upperChestPoint.clone().add(new THREE.Vector3(0, 0.03, 0)), 0.155, 0.15, teeCloth, 32);
    attach(upper, chest);
    tee.push(upper);
    const neck = ringAt(upperChestPoint.clone().add(new THREE.Vector3(0, 0.035, 0)), 0.075, 0.012, teeTrim);
    attach(neck, chest);
    tee.push(neck);
    for (const side of [-1, 1]) {
      const shoulder = side < 0 ? leftShoulderPoint : rightShoulderPoint;
      const elbow = side < 0 ? leftElbow : rightElbow;
      const upperArm = side < 0 ? leftUpperArm : rightUpperArm;
      if (!shoulder || !elbow) continue;
      const sleeveEnd = shoulder.clone().lerp(elbow, 0.42);
      const sleeve = cylinderBetween(shoulder, sleeveEnd, 0.062, 0.055, teeCloth, 24);
      attach(sleeve, upperArm);
      tee.push(sleeve);
      const cap = sphereAt(shoulder, 0.066, teeCloth, new THREE.Vector3(1, 0.85, 1));
      attach(cap, upperArm);
      tee.push(cap);
    }
  }

  // Default shoes for avatars whose base body has bare feet.
  for (const [foot, side] of [[leftFoot, -1], [rightFoot, 1]] as const) {
    if (!foot) continue;
    const p = new THREE.Vector3();
    foot.getWorldPosition(p);
    const body = sphereAt(p.clone().add(new THREE.Vector3(0, -0.035, 0.055)), 0.085, shoe, new THREE.Vector3(1, 0.55, 1.65));
    attach(body, foot);
    shoes.push(body);
    const soleMesh = boxAt(p.clone().add(new THREE.Vector3(0, -0.075, 0.055)), new THREE.Vector3(0.11, 0.025, 0.24), sole);
    attach(soleMesh, foot);
    shoes.push(soleMesh);
    const toe = sphereAt(p.clone().add(new THREE.Vector3(0, -0.045, 0.15)), 0.055, shoe, new THREE.Vector3(1, 0.6, 1.1));
    attach(toe, foot);
    shoes.push(toe);
    const lace = boxAt(p.clone().add(new THREE.Vector3(0, -0.005, 0.08)), new THREE.Vector3(0.06, 0.008, 0.1), sole);
    attach(lace, foot);
    shoes.push(lace);
    void side;
  }

  return { jeans, cargo: cargoPieces, slip, jacket, cardigan, tee, shoes };
}

export function disposeProceduralGarments(garments: ProceduralGarments): void {
  for (const list of Object.values(garments)) {
    for (const mesh of list) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) material.map?.dispose();
        material.dispose();
      }
    }
  }
}
