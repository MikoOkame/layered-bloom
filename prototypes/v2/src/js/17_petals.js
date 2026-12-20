// ---- 花びら ----
// いつもは少しずつ舞い落ちる。そろったときは、キューブのまわりから一度に舞い上がる。
// 不透明な小さな板で作る（半透明は使わない）。
const PETALS = (()=>{
  const N = 120, AMBIENT = 30;
  const shape = new T.Shape();
  shape.moveTo(0, -0.1);
  shape.bezierCurveTo(0.09, -0.06, 0.08, 0.07, 0, 0.1);
  shape.bezierCurveTo(-0.08, 0.07, -0.09, -0.06, 0, -0.1);
  const geo = new T.ShapeGeometry(shape, 6);
  const mat = new T.MeshBasicMaterial({color:0xffffff, side:T.DoubleSide});   // 裏が暗くならないよう、光を受けない色で
  const mesh = new T.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  const cols = [0xf7b8cb, 0xf9cfdb, 0xfdeff2, 0xf29ab6];
  const c = new T.Color(), o = new T.Object3D();
  const P = [];
  for (let i = 0; i < N; i++){
    P.push({p:new V3(), v:new V3(), rot:new T.Euler(), spin:new V3(), sway:rnd(0, 6.3), on:i < AMBIENT, s:rnd(0.8, 1.25)});
    mesh.setColorAt(i, c.set(cols[i % cols.length]));
  }
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  function respawn(q, anywhere){
    q.p.set(rnd(-11, 11), anywhere ? rnd(GROUND, 9) : rnd(7, 10), rnd(-11, 5));
    q.v.set(rnd(-0.15, 0.25), -rnd(0.35, 0.6), rnd(-0.1, 0.1));
    q.rot.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3));
    q.spin.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2));
  }
  for (let i = 0; i < AMBIENT; i++) respawn(P[i], true);
  function burst(){
    for (let i = AMBIENT; i < N; i++){
      const q = P[i], d = new V3(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize();
      q.p.copy(cubeRoot.position).addScaledVector(d, rnd(2, 2.7));
      q.v.copy(d).multiplyScalar(rnd(2.5, 5)); q.v.y += rnd(1.5, 3);
      q.rot.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3));
      q.spin.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5));
      q.on = true;
    }
  }
  function tick(dt, t){
    for (let i = 0; i < N; i++){
      const q = P[i];
      if (!q.on){ o.scale.setScalar(0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); continue; }
      // 空気の抵抗で、ゆっくり落ちる速さに近づく
      const k = Math.min(1, dt*1.6);
      q.v.x += (0.08 + 0.18*Math.sin(t*0.5 + q.sway) - q.v.x)*k;
      q.v.y += (-0.45 - q.v.y)*k;
      q.v.z += (0.05*Math.sin(t*0.7 + q.sway*2) - q.v.z)*k;
      q.p.addScaledVector(q.v, dt);
      q.rot.x += q.spin.x*dt; q.rot.y += q.spin.y*dt; q.rot.z += q.spin.z*dt;
      if (q.p.y < GROUND + 0.02 || Math.abs(q.p.x) > 16){
        if (i < AMBIENT) respawn(q, false); else q.on = false;
      }
      o.position.copy(q.p); o.rotation.copy(q.rot); o.scale.setScalar(q.s);
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {burst, tick};
})();
