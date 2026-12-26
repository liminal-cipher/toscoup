import React from "react";
import Svg, { Circle, Path } from "react-native-svg";

// Small, consistent line icons for native controls. The enclosing touchable
// supplies accessible text; the glyph itself is decorative.
export default function WalletIcon({ name, size = 22, color = "#52647D" }) {
  const common = { stroke: color, strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" };
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    {name === "search" && <><Circle cx="10.5" cy="10.5" r="6" {...common} /><Path d="M15 15l4.5 4.5" {...common} /></>}
    {name === "plus" && <Path d="M12 5v14M5 12h14" {...common} />}
    {name === "more" && <>{[5,12,19].map(x=><Circle key={x} cx={x} cy="12" r="1.6" fill={color}/>)}</>}
    {name === "chevron" && <Path d="M9 5l7 7-7 7" {...common} />}
    {name === "back" && <Path d="M15 5l-7 7 7 7" {...common} />}
    {name === "filter" && <Path d="M4 7h16M7 12h10m-7 5h4" {...common} />}
    {name === "sort" && <Path d="M7 4v16m-3-3 3 3 3-3M17 20V4m-3 3 3-3 3 3" {...common} />}
    {name === "wallet" && <><Path d="M4 6h15a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2V7a3 3 0 0 1 3-3h11" {...common}/><Path d="M21 10h-6a3 3 0 0 0 0 6h6" {...common}/><Circle cx="15.5" cy="13" r="1" fill={color}/></>}
    {name === "settings" && <><Circle cx="12" cy="12" r="3" {...common}/><Path d="m10 3-.7 2.2-2 .9-2.1-1.1-2 3.5 1.8 1.6v2.4L3.2 14l2 3.5 2.2-1.1 2 .9L10 20h4l.7-2.7 2-.9 2.1 1.1 2-3.5-1.8-1.5v-2.4l1.8-1.6-2-3.5-2.1 1-2-.8L14 3z" {...common}/></>}
    {name === "photo" && <><Path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 16l5-5 4 4 3-3 6 6" {...common}/><Circle cx="16" cy="8" r="1.3" {...common}/></>}
    {name === "scan" && <Path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 7v10m3-10v10m4-10v10m3-10v10" {...common}/>}
    {name === "edit" && <Path d="m5 16 10-10 3 3-10 10H5zm10-10 2-2 3 3-2 2M4 21h16" {...common}/>}
    {name === "expand" && <Path d="M7.5 3H3v4.5M16.5 3H21v4.5M3 16.5V21h4.5M21 16.5V21h-4.5" {...common} />}
    {name === "down" && <Path d="M6 9l6 6 6-6" {...common} />}
  </Svg>;
}
