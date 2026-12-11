// The simulation and hit tests keep their world coordinates on computers without WebGL.
function createCanvasRenderer(oldCanvas) {
  const canvas=oldCanvas.cloneNode(false);
  oldCanvas.replaceWith(canvas);
  const ctx=canvas.getContext('2d');
  let w=0,h=0,ratio=1;
  return {
    setPixelRatio(value){ratio=Math.min(value,1);},
    setSize(width,height){w=width;h=height;canvas.width=w*ratio;canvas.height=h*ratio;},
    setClearColor(){},
    render(scene,camera){
      const scale=h/(2*camera.position.z*Math.tan(camera.fov*Math.PI/360));
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
      ctx.translate(w/2,h/2);
      for(const o of objects){
        const image=o.material.map?.image;
        if(!image)continue;
        ctx.save();ctx.translate(o.position.x*scale,-o.position.y*scale);ctx.rotate(-o.rotation.z);
        const size=o.scale.x*scale;
        ctx.drawImage(image,-size/2,-size/2,size,size);ctx.restore();
      }
      for(const p of particles){
        ctx.fillStyle='#'+p.material.color.getHexString();
        ctx.fillRect(p.position.x*scale,-p.position.y*scale,3,3);
      }
      if(bladeTrail.length<2)return;
      ctx.beginPath();ctx.strokeStyle='#'+bladeMesh.material.color.getHexString();ctx.lineWidth=Math.max(2,scale*.18);
      bladeTrail.forEach((v,i)=>{if(i)ctx.lineTo(v.x*scale,-v.y*scale);else ctx.moveTo(v.x*scale,-v.y*scale);});
      ctx.stroke();
    }
  };
}
