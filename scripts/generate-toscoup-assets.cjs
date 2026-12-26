// Generate launcher renditions from the approved ToScoup master artwork.
const fs = require("node:fs");
const path = require("node:path");
const { PNG } = require("pngjs");
const root = path.join(__dirname, "..", "assets");
const master = PNG.sync.read(fs.readFileSync(path.join(root, "toscoup-icon-source.png")));
if (master.width !== master.height) throw new Error("Artwork must be square");

const bg = [163, 201, 247];
const n = master.width;
const foreground = Buffer.from(master.data);
// Remove only the blue tile background. The illustrated mark is warm-toned
// with isolated dark navy perforations. Edge colours match the adaptive tile.
for (let i = 0; i < foreground.length; i += 4) {
  const [r, g, b] = foreground.subarray(i, i + 3);
  if (Math.max(Math.abs(r-bg[0]), Math.abs(g-bg[1]), Math.abs(b-bg[2])) <= 28) {
    foreground[i+3] = 0;
  }
}
function sample(source, x, y) {
  if (x < 0 || y < 0 || x >= n-1 || y >= n-1) return [0,0,0,0];
  const ix = Math.floor(x), iy = Math.floor(y), dx = x-ix, dy = y-iy;
  const weights = [(1-dx)*(1-dy), dx*(1-dy), (1-dx)*dy, dx*dy];
  const indexes = [(iy*n+ix)*4, (iy*n+ix+1)*4, ((iy+1)*n+ix)*4, ((iy+1)*n+ix+1)*4];
  let alpha=0, r=0, g=0, b=0;
  indexes.forEach((i,j)=>{
    const w=weights[j]*source[i+3]/255;
    alpha+=w; r+=source[i]*w; g+=source[i+1]*w; b+=source[i+2]*w;
  });
  return alpha ? [Math.round(r/alpha),Math.round(g/alpha),Math.round(b/alpha),Math.round(alpha*255)] : [0,0,0,0];
}
function render(name, size, kind) {
  const png = new PNG({width:size,height:size});
  const scale = kind==="adaptive" ? 0.60 : 1;
  const radius = size*0.215;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const sx=(x+0.5-size/2)*n/(size*scale)+n/2-0.5;
    const sy=(y+0.5-size/2)*n/(size*scale)+n/2-0.5;
    const rgba=sample(kind==="adaptive"?foreground:master.data,Math.max(kind==="adaptive"?-n:0,Math.min(kind==="adaptive"?2*n:n-1.001,sx)),Math.max(kind==="adaptive"?-n:0,Math.min(kind==="adaptive"?2*n:n-1.001,sy)));
    if(kind==="rounded"){
      const px=Math.max(0,Math.abs(x+0.5-size/2)-(size/2-radius));
      const py=Math.max(0,Math.abs(y+0.5-size/2)-(size/2-radius));
      rgba[3]=Math.round(rgba[3]*Math.max(0,Math.min(1,radius+0.5-Math.hypot(px,py))));
    }
    const i=(y*size+x)*4;
    png.data.set(rgba,i);
    if(kind==="square") png.data[i+3]=255;
  }
  fs.writeFileSync(path.join(root,name+".png"),PNG.sync.write(png,{colorType:kind==="square"?2:6}));
}
render("icon",1024,"square");
render("adaptive-icon",1024,"adaptive");
render("splash-icon",1024,"rounded");
render("favicon",64,"rounded");
