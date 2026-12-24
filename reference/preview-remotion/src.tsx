import React from "react";
import {Composition, Interactive} from "remotion";
const Scene: React.FC = () => <>
  <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",background:"radial-gradient(circle at 50% 40%, #334e8b, #101522 65%)",color:"white",fontFamily:"Arial"}}><div style={{fontSize:72,fontWeight:700}}>MotionStudio</div><div style={{fontSize:24,color:"#a9badc",marginTop:16}}>Remotion preview · 10 seconds</div><div style={{width:520,height:8,background:"#27334b",marginTop:28}}><div style={{height:8,width:"100%",background:"#68e0cf"}}/></div></div>
  <Interactive.Div
    name="Text"
    style={{
      position: "absolute",
      translate: "590.5px 329px",
      fontFamily: "sans-serif",
      fontSize: 54,
      color: "white"
    }}
  >Text</Interactive.Div>
</>;
export const RemotionRoot: React.FC = () => <Composition id="MotionStudio10s" component={Scene} durationInFrames={300} fps={30} width={1280} height={720}/>;
