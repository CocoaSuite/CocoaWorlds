// Single-pass additions; approximations are explicitly named and documented.
import type { NodeDef } from './nodes';

export const EXPANDED_NODES: NodeDef[] = [
  {
    "type": "gaborNoise",
    "group": "make",
    "label": {
      "en": "Gabor noise",
      "ru": "Шум Габора"
    },
    "hint": {
      "en": "Periodic localized directional wave kernels.",
      "ru": "Периодические направленные волновые ядра."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      },
      {
        "id": "frequency",
        "kind": "number",
        "label": {
          "en": "Frequency",
          "ru": "Частота"
        },
        "default": 3,
        "min": 0.5,
        "max": 10,
        "step": 0.01
      },
      {
        "id": "spread",
        "kind": "number",
        "label": {
          "en": "Spread",
          "ru": "Ширина ядра"
        },
        "default": 0.55,
        "min": 0.15,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 q=uv*p_scale,c=floor(q); float a=p_angle*PI/180.; vec2 dir=vec2(cos(a),sin(a)); float sum=0.,w=0.;\nfor(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 k=c+vec2(float(x),float(y));vec2 h=mod(k,p_scale)+seedv(p_seed);vec2 d=q-k-hash22(h);float g=exp(-dot(d,d)/(p_spread*p_spread));sum+=g*cos(2.*PI*(dot(d,dir)*p_frequency+hash12(h+3.)));w+=g;}\nfloat v=.5+.5*sum/max(w,1e-5);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "perlinWorms",
    "group": "make",
    "label": {
      "en": "Perlin worms",
      "ru": "Извилистые линии"
    },
    "hint": {
      "en": "Warped periodic ridges forming winding paths.",
      "ru": "Искажённые периодические линии."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 q=uv*p_scale;float w=gradNoise(q,p_scale,p_seed)-.5;float f=abs(sin(2.*PI*(q.x+3.*p_amount*w)));float v=1.-smoothstep(p_width,p_width+.04,f);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "voronoiFracture",
    "group": "make",
    "label": {
      "en": "Voronoi fracture",
      "ru": "Разлом Вороного"
    },
    "hint": {
      "en": "Cell boundaries form a fracture mask.",
      "ru": "Границы ячеек образуют маску трещин."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      },
      {
        "id": "jitter",
        "kind": "number",
        "label": {
          "en": "Jitter",
          "ru": "Разброс"
        },
        "default": 0.9,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec3 f=voronoi(uv,p_scale,p_jitter,p_seed);float v=1.-smoothstep(p_width*.25,p_width*.25+.015,f.y-f.x);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "arabicMosaic",
    "group": "make",
    "label": {
      "en": "Arabic mosaic",
      "ru": "Арабская мозаика"
    },
    "hint": {
      "en": "Interlaced eight-point geometric ornament.",
      "ru": "Переплетённый восьмилучевой орнамент."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      }
    ],
    "glsl": "vec2 q=abs(fract(uv*p_scale)-.5);float d1=abs(max(q.x,q.y)-.32);float d2=abs((q.x+q.y)*.70710678-.32);float v=1.-smoothstep(p_width*.2,p_width*.2+.015,min(d1,d2));\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "chainmail",
    "group": "make",
    "label": {
      "en": "Chainmail",
      "ru": "Кольчуга"
    },
    "hint": {
      "en": "Alternating interlocking ring pattern.",
      "ru": "Узор из чередующихся колец."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      }
    ],
    "glsl": "vec2 q=uv*p_scale;float d=10.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 k=floor(q)+vec2(float(x),float(y));vec2 a=q-k-vec2(.5+.25*mod(mod(k.y,p_scale),2.),.5);float r=length(a*vec2(1.,1.25));d=min(d,abs(r-.43));}float v=1.-smoothstep(p_width*.35,p_width*.35+.025,d);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "fabricKnit",
    "group": "make",
    "label": {
      "en": "Fabric knit",
      "ru": "Вязаное полотно"
    },
    "hint": {
      "en": "Alternating looping yarn ridges.",
      "ru": "Чередующиеся петли пряжи."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      }
    ],
    "glsl": "vec2 q=uv*p_scale;vec2 f=fract(q);float t=abs(f.x-.5);float d=abs(t-(.16+.11*sin(2.*PI*f.y)));float v=1.-smoothstep(p_width*.35,p_width*.35+.025,d);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "perforatedSurface",
    "group": "make",
    "label": {
      "en": "Perforated surface",
      "ru": "Перфорация"
    },
    "hint": {
      "en": "Periodic round holes on a square or staggered grid.",
      "ru": "Периодические отверстия на обычной или шахматной сетке."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "hole",
        "kind": "number",
        "label": {
          "en": "Hole radius",
          "ru": "Радиус отверстия"
        },
        "default": 0.28,
        "min": 0.03,
        "max": 0.49,
        "step": 0.01
      },
      {
        "id": "stagger",
        "kind": "bool",
        "label": {
          "en": "Stagger",
          "ru": "Смещение"
        },
        "default": true
      }
    ],
    "glsl": "vec2 q=uv*p_scale;q.x+=p_stagger*.25*cos(PI*mod(floor(q.y),p_scale));float d=length(fract(q)-.5);float v=smoothstep(p_hole,p_hole+.02,d);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "roofShingles",
    "group": "make",
    "label": {
      "en": "Roof shingles",
      "ru": "Кровельная черепица"
    },
    "hint": {
      "en": "Staggered overlapping shingle height pattern.",
      "ru": "Рельеф перекрывающихся рядов черепицы."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "columns",
        "kind": "int",
        "label": {
          "en": "Columns",
          "ru": "Столбцы"
        },
        "default": 6,
        "min": 1,
        "max": 32
      },
      {
        "id": "rows",
        "kind": "int",
        "label": {
          "en": "Rows",
          "ru": "Ряды"
        },
        "default": 8,
        "min": 1,
        "max": 32
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 q=uv*vec2(p_columns,p_rows);float row=mod(floor(q.y),p_rows);q.x+=.5*mod(row,2.);vec2 f=fract(q);float seam=smoothstep(0.,p_width,min(f.x,1.-f.x));float h=hash12(mod(floor(q),vec2(p_columns,p_rows))+seedv(p_seed));float v=seam*(.25+.55*f.y+.2*p_amount*h)*smoothstep(0.,.04,f.y);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "directionalDistance",
    "group": "change",
    "label": {
      "en": "Directional distance",
      "ru": "Направленное расстояние"
    },
    "hint": {
      "en": "Bounded distance to a mask along a ray.",
      "ru": "Расстояние до маски вдоль луча."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Mask",
          "ru": "Маска"
        },
        "fallback": [
          0,
          0,
          0
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      }
    ],
    "glsl": "float a=p_angle*PI/180.;vec2 d=vec2(cos(a),sin(a));float v=0.;for(int k=0;k<=32;k++){float t=float(k)/32.;if(inG_in(uv-d*t*p_radius)>.5){v=1.-t;break;}}\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "signedDistanceField",
    "group": "change",
    "label": {
      "en": "Signed distance field (sampled)",
      "ru": "Знаковое поле расстояний (приближ.)"
    },
    "hint": {
      "en": "Bounded radial approximation; 0.5 is the mask boundary.",
      "ru": "Приближённое радиальное расстояние; 0,5 — граница."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Mask",
          "ru": "Маска"
        },
        "fallback": [
          0,
          0,
          0
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      }
    ],
    "glsl": "float inside=step(.5,inG_in(uv));float best=1.;for(int r=1;r<=12;r++){float t=float(r)/12.;for(int a=0;a<16;a++){float th=float(a)*PI/8.;float k=step(.5,inG_in(uv+vec2(cos(th),sin(th))*t*p_radius));if(k!=inside)best=min(best,t);}if(best<1.)break;}float v=.5+(inside-.5)*best;\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "medianFilter",
    "group": "change",
    "label": {
      "en": "Median filter",
      "ru": "Медианный фильтр"
    },
    "hint": {
      "en": "Median of nine samples per channel.",
      "ru": "Медиана девяти выборок по каждому каналу."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      }
    ],
    "glsl": "vec3 s[9];int k=0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){s[k]=inC_in(uv+vec2(float(x),float(y))*p_radius).rgb;k++;}\nfor(int a=0;a<9;a++)for(int b=a+1;b<9;b++){vec3 lo=min(s[a],s[b]),hi=max(s[a],s[b]);s[a]=lo;s[b]=hi;}outColor=vec4(s[4],1.);"
  },
  {
    "type": "bilateralBlur",
    "group": "change",
    "label": {
      "en": "Bilateral blur",
      "ru": "Двустороннее размытие"
    },
    "hint": {
      "en": "Blur with color-sensitive weights to preserve edges.",
      "ru": "Размытие с учётом цветовых границ."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "sensitivity",
        "kind": "number",
        "label": {
          "en": "Edge sensitivity",
          "ru": "Чувствительность"
        },
        "default": 12,
        "min": 0,
        "max": 64,
        "step": 0.5
      }
    ],
    "glsl": "vec3 base=inC_in(uv).rgb,sum=vec3(0.);float total=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 d=vec2(float(x),float(y));vec3 c=inC_in(uv+d*p_radius*.5).rgb;vec3 e=c-base;float w=exp(-dot(d,d)*.3-dot(e,e)*p_sensitivity);sum+=c*w;total+=w;}outColor=vec4(sum/max(total,1e-5),1.);"
  },
  {
    "type": "anisotropicBlur",
    "group": "change",
    "label": {
      "en": "Anisotropic blur",
      "ru": "Анизотропное размытие"
    },
    "hint": {
      "en": "Blur along a direction modulated by a grayscale angle map.",
      "ru": "Размытие вдоль направления карты углов."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      },
      {
        "id": "direction",
        "kind": "grey",
        "label": {
          "en": "Direction",
          "ru": "Направление"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "float a=p_angle*PI/180.+(inG_direction(uv)-.5)*2.*PI*p_amount*h_direction;vec2 d=vec2(cos(a),sin(a));vec3 s=vec3(0.);for(int k=-8;k<=8;k++)s+=inC_in(uv+d*float(k)*p_radius/8.).rgb;outColor=vec4(s/17.,1.);"
  },
  {
    "type": "displacement",
    "group": "change",
    "label": {
      "en": "XY displacement",
      "ru": "Смещение XY"
    },
    "hint": {
      "en": "Independent signed horizontal and vertical displacement maps.",
      "ru": "Независимые карты горизонтального и вертикального смещения."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      },
      {
        "id": "x",
        "kind": "grey",
        "label": {
          "en": "X offset",
          "ru": "Смещение X"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      },
      {
        "id": "y",
        "kind": "grey",
        "label": {
          "en": "Y offset",
          "ru": "Смещение Y"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "xAmount",
        "kind": "number",
        "label": {
          "en": "X strength",
          "ru": "Сила X"
        },
        "default": 0.05,
        "min": -0.5,
        "max": 0.5,
        "step": 0.01
      },
      {
        "id": "yAmount",
        "kind": "number",
        "label": {
          "en": "Y strength",
          "ru": "Сила Y"
        },
        "default": 0.05,
        "min": -0.5,
        "max": 0.5,
        "step": 0.01
      }
    ],
    "glsl": "vec2 d=vec2((inG_x(uv)-.5)*p_xAmount,(inG_y(uv)-.5)*p_yAmount)*2.;outColor=inC_in(uv+d);"
  },
  {
    "type": "kaleidoscope",
    "group": "change",
    "label": {
      "en": "Kaleidoscope",
      "ru": "Калейдоскоп"
    },
    "hint": {
      "en": "Fold a texture into mirrored angular sectors.",
      "ru": "Зеркальные угловые сектора текстуры."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "segments",
        "kind": "int",
        "label": {
          "en": "Segments",
          "ru": "Секторы"
        },
        "default": 6,
        "min": 2,
        "max": 24
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      }
    ],
    "glsl": "vec2 q=uv-.5;float a=atan(q.y,q.x)+p_angle*PI/180.;float w=2.*PI/p_segments;a=abs(mod(a+w*.5,w)-w*.5);outColor=inC_in(.5+length(q)*vec2(cos(a),sin(a)));"
  },
  {
    "type": "quadTransform",
    "group": "change",
    "label": {
      "en": "Quad transform",
      "ru": "Четырёхугольная трансформация"
    },
    "hint": {
      "en": "Inverse bilinear mapping from four corners; outside is black.",
      "ru": "Обратное билинейное преобразование по четырём углам."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "tlX",
        "kind": "number",
        "label": {
          "en": "TL X",
          "ru": "TL X"
        },
        "default": 0,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "tlY",
        "kind": "number",
        "label": {
          "en": "TL Y",
          "ru": "TL Y"
        },
        "default": 0,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "trX",
        "kind": "number",
        "label": {
          "en": "TR X",
          "ru": "TR X"
        },
        "default": 1,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "trY",
        "kind": "number",
        "label": {
          "en": "TR Y",
          "ru": "TR Y"
        },
        "default": 0,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "blX",
        "kind": "number",
        "label": {
          "en": "BL X",
          "ru": "BL X"
        },
        "default": 0,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "blY",
        "kind": "number",
        "label": {
          "en": "BL Y",
          "ru": "BL Y"
        },
        "default": 1,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "brX",
        "kind": "number",
        "label": {
          "en": "BR X",
          "ru": "BR X"
        },
        "default": 1,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      },
      {
        "id": "brY",
        "kind": "number",
        "label": {
          "en": "BR Y",
          "ru": "BR Y"
        },
        "default": 1,
        "min": -0.5,
        "max": 1.5,
        "step": 0.01
      }
    ],
    "glsl": "vec2 a=vec2(p_tlX,p_tlY),b=vec2(p_trX,p_trY)-a,c=vec2(p_blX,p_blY)-a,d=vec2(p_brX,p_brY)-a-b-c;vec2 q=uv;for(int k=0;k<8;k++){vec2 e=a+b*q.x+c*q.y+d*q.x*q.y-uv;vec2 j=b+d*q.y,l=c+d*q.x;float det=j.x*l.y-j.y*l.x;if(abs(det)<1e-6)break;q-=vec2(l.y*e.x-l.x*e.y,-j.y*e.x+j.x*e.y)/det;}vec2 err=a+b*q.x+c*q.y+d*q.x*q.y-uv;outColor=(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))||length(err)>.001)?vec4(0.,0.,0.,1.):inC_in(clamp(q,vec2(0.),vec2(1.-u_px*.5)));"
  },
  {
    "type": "atlasSampler",
    "group": "change",
    "label": {
      "en": "Atlas sampler",
      "ru": "Выбор из атласа"
    },
    "hint": {
      "en": "Sample one atlas cell, inset to reduce bleeding.",
      "ru": "Выбор ячейки атласа с отступом от границ."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "columns",
        "kind": "int",
        "label": {
          "en": "Columns",
          "ru": "Столбцы"
        },
        "default": 4,
        "min": 1,
        "max": 32
      },
      {
        "id": "rows",
        "kind": "int",
        "label": {
          "en": "Rows",
          "ru": "Строки"
        },
        "default": 4,
        "min": 1,
        "max": 32
      },
      {
        "id": "index",
        "kind": "int",
        "label": {
          "en": "Index",
          "ru": "Индекс"
        },
        "default": 0,
        "min": 0,
        "max": 1023
      },
      {
        "id": "inset",
        "kind": "number",
        "label": {
          "en": "Inset",
          "ru": "Отступ"
        },
        "default": 0.01,
        "min": 0,
        "max": 0.2,
        "step": 0.001
      }
    ],
    "glsl": "vec2 grid=vec2(p_columns,p_rows);float k=clamp(p_index,0.,p_columns*p_rows-1.);vec2 c=vec2(mod(k,p_columns),floor(k/p_columns));outColor=inC_in((c+mix(vec2(p_inset),vec2(1.-p_inset),uv))/grid);"
  },
  {
    "type": "seamlessStamp",
    "group": "combine",
    "label": {
      "en": "Seamless stamp",
      "ru": "Бесшовный штамп"
    },
    "hint": {
      "en": "Overlay a masked decal using wrapped coordinates.",
      "ru": "Наложение декали с маской и периодическим переносом."
    },
    "inputs": [
      {
        "id": "base",
        "kind": "color",
        "label": {
          "en": "Base",
          "ru": "Основа"
        },
        "fallback": [
          0,
          0,
          0
        ]
      },
      {
        "id": "decal",
        "kind": "color",
        "label": {
          "en": "Decal",
          "ru": "Декаль"
        },
        "fallback": [
          1,
          1,
          1
        ]
      },
      {
        "id": "mask",
        "kind": "grey",
        "label": {
          "en": "Decal mask",
          "ru": "Маска декали"
        },
        "fallback": [
          1,
          1,
          1
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "x",
        "kind": "number",
        "label": {
          "en": "Center X",
          "ru": "Центр X"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "y",
        "kind": "number",
        "label": {
          "en": "Center Y",
          "ru": "Центр Y"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "size",
        "kind": "number",
        "label": {
          "en": "Size",
          "ru": "Размер"
        },
        "default": 0.4,
        "min": 0.01,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "vec2 q=fract(uv-vec2(p_x,p_y)+.5)-.5;float a=-p_angle*PI/180.;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q/p_size+.5;float m=all(greaterThanEqual(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))?inG_mask(q)*p_amount:0.;outColor=vec4(mix(inC_base(uv).rgb,inC_decal(q).rgb,m),1.);"
  },
  {
    "type": "pitting",
    "group": "surface",
    "label": {
      "en": "Pitting",
      "ru": "Точечная коррозия"
    },
    "hint": {
      "en": "Subtract randomized small depressions from height.",
      "ru": "Случайные мелкие углубления на карте высоты."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Height",
          "ru": "Высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "density",
        "kind": "number",
        "label": {
          "en": "Density",
          "ru": "Плотность"
        },
        "default": 0.6,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "depth",
        "kind": "number",
        "label": {
          "en": "Depth",
          "ru": "Глубина"
        },
        "default": 0.3,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 q=uv*p_scale;float pit=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 k=floor(q)+vec2(float(x),float(y));vec2 h=mod(k,p_scale)+seedv(p_seed);float d=length(q-k-hash22(h));if(hash12(h+8.)<p_density)pit=max(pit,1.-smoothstep(0.,p_width,d));}float v=inG_in(uv)-p_depth*pit;\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "paintPeeling",
    "group": "surface",
    "label": {
      "en": "Paint peeling",
      "ru": "Отслоение краски"
    },
    "hint": {
      "en": "Threshold a distorted noise field, with optional damage mask.",
      "ru": "Пороговая маска отслоения с дополнительной маской повреждения."
    },
    "inputs": [
      {
        "id": "damage",
        "kind": "grey",
        "label": {
          "en": "Damage mask",
          "ru": "Маска повреждений"
        },
        "fallback": [
          1,
          1,
          1
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 d=vec2(gradNoise(uv*p_scale,p_scale,p_seed),gradNoise(uv*p_scale,p_scale,p_seed+1.))-.5;float f=fbm(uv+d/p_scale,p_scale,4.,.6,0.,p_seed+3.);float v=smoothstep(1.-p_amount-.04,1.-p_amount+.04,f)*inG_damage(uv);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "rustSpread",
    "group": "surface",
    "label": {
      "en": "Rust spread (sampled)",
      "ru": "Распространение ржавчины (приближ.)"
    },
    "hint": {
      "en": "Bounded expansion of a corrosion mask with noisy edges.",
      "ru": "Расширение маски коррозии с неровными краями."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Mask",
          "ru": "Маска"
        },
        "fallback": [
          0,
          0,
          0
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "float v=inG_in(uv);float rad=p_radius*mix(1.,fbm(uv,p_scale,3.,.5,0.,p_seed),p_amount);for(int r=1;r<=4;r++)for(int a=0;a<12;a++){float t=float(a)*PI/6.;v=max(v,inG_in(uv+vec2(cos(t),sin(t))*rad*float(r)/4.)*(1.-.1*float(r)));}\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "waterStains",
    "group": "surface",
    "label": {
      "en": "Water stains",
      "ru": "Водяные разводы"
    },
    "hint": {
      "en": "Noisy rings and mineral residue around cell-shaped stains.",
      "ru": "Неровные кольца и минеральные разводы."
    },
    "inputs": [],
    "output": "grey",
    "params": [
      {
        "id": "scale",
        "kind": "int",
        "label": {
          "en": "Scale",
          "ru": "Масштаб"
        },
        "default": 8,
        "min": 1,
        "max": 64
      },
      {
        "id": "width",
        "kind": "number",
        "label": {
          "en": "Width",
          "ru": "Ширина"
        },
        "default": 0.12,
        "min": 0.005,
        "max": 0.49,
        "step": 0.005
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec3 f=voronoi(uv,p_scale,1.,p_seed);float d=f.x+(fbm(uv,p_scale*2.,3.,.5,0.,p_seed+1.)-.5)*p_amount*.3;float v=1.-smoothstep(p_width*.25,p_width*.25+.035,abs(d-.35));\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "impactDamage",
    "group": "surface",
    "label": {
      "en": "Impact damage",
      "ru": "Ударные повреждения"
    },
    "hint": {
      "en": "Radial dent and raised rim stamped into a height field.",
      "ru": "Круговая вмятина с приподнятым краем на карте высот."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Height",
          "ru": "Высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "x",
        "kind": "number",
        "label": {
          "en": "Center X",
          "ru": "Центр X"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "y",
        "kind": "number",
        "label": {
          "en": "Center Y",
          "ru": "Центр Y"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "depth",
        "kind": "number",
        "label": {
          "en": "Depth",
          "ru": "Глубина"
        },
        "default": 0.3,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "rim",
        "kind": "number",
        "label": {
          "en": "Rim height",
          "ru": "Высота края"
        },
        "default": 0.15,
        "min": 0,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "float d=length(fract(uv-vec2(p_x,p_y)+.5)-.5)/p_radius;float dent=1.-smoothstep(0.,.85,d);float rim=1.-smoothstep(.0,.2,abs(d-.85));float v=inG_in(uv)-p_depth*dent+p_rim*rim;\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "normalToCurvature",
    "group": "surface",
    "label": {
      "en": "Normal to curvature",
      "ru": "Нормали в кривизну"
    },
    "hint": {
      "en": "Estimate curvature from changes of tangent normal components.",
      "ru": "Оценка кривизны по изменению компонентов нормали."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Normal",
          "ru": "Нормаль"
        },
        "fallback": [
          0.5,
          0.5,
          1
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "strength",
        "kind": "number",
        "label": {
          "en": "Strength",
          "ru": "Сила"
        },
        "default": 1,
        "min": 0,
        "max": 8,
        "step": 0.01
      }
    ],
    "glsl": "vec2 d=vec2(p_radius,0.);float dx=inC_in(uv+d).r-inC_in(uv-d).r;d=d.yx;float dy=inC_in(uv+d).g-inC_in(uv-d).g;float v=.5+(dx+dy)*p_strength*.5;\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "normalFormatConverter",
    "group": "surface",
    "label": {
      "en": "Normal format converter",
      "ru": "Конвертер нормалей"
    },
    "hint": {
      "en": "Flip the green channel between DirectX and OpenGL conventions.",
      "ru": "Инверсия зелёного канала между DirectX и OpenGL."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Normal",
          "ru": "Нормаль"
        },
        "fallback": [
          0.5,
          0.5,
          1
        ]
      }
    ],
    "output": "color",
    "params": [],
    "glsl": "vec3 c=inC_in(uv).rgb;outColor=vec4(c.r,1.-c.g,c.b,1.);"
  },
  {
    "type": "bentNormal",
    "group": "surface",
    "label": {
      "en": "Bent normal (sampled)",
      "ru": "Изогнутая нормаль (приближ.)"
    },
    "hint": {
      "en": "Approximate unoccluded direction from surrounding heights.",
      "ru": "Приближённое направление незатенённого пространства."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Height",
          "ru": "Высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "float h=inG_in(uv);vec3 s=vec3(0.,0.,1.);for(int a=0;a<16;a++){float t=float(a)*PI/8.;vec2 d=vec2(cos(t),sin(t));float rise=max(0.,inG_in(uv+d*p_radius)-h);s.xy-=d*rise*p_amount;}outColor=vec4(normalize(s)*.5+.5,1.);"
  },
  {
    "type": "directionalOcclusion",
    "group": "surface",
    "label": {
      "en": "Directional occlusion",
      "ru": "Направленное затенение"
    },
    "hint": {
      "en": "Sample horizon height along a chosen direction.",
      "ru": "Выборки высоты вдоль заданного направления."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "grey",
        "label": {
          "en": "Height",
          "ru": "Высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "radius",
        "kind": "number",
        "label": {
          "en": "Radius",
          "ru": "Радиус"
        },
        "default": 0.02,
        "min": 0.001,
        "max": 0.15,
        "step": 0.001
      },
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      },
      {
        "id": "strength",
        "kind": "number",
        "label": {
          "en": "Strength",
          "ru": "Сила"
        },
        "default": 2,
        "min": 0,
        "max": 12,
        "step": 0.01
      }
    ],
    "glsl": "float a=p_angle*PI/180.;vec2 d=vec2(cos(a),sin(a));float h=inG_in(uv),o=0.;for(int k=1;k<=24;k++){float t=float(k)/24.;o=max(o,max(0.,inG_in(uv+d*p_radius*t)-h)/(t+.1));}float v=1.-o*p_strength;\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "heightBlendMask",
    "group": "combine",
    "label": {
      "en": "Height blend mask",
      "ru": "Маска смешивания высот"
    },
    "hint": {
      "en": "Reusable weight for matching PBR channel blends.",
      "ru": "Единая маска смешивания каналов PBR."
    },
    "inputs": [
      {
        "id": "top",
        "kind": "grey",
        "label": {
          "en": "Top height",
          "ru": "Верхняя высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      },
      {
        "id": "bottom",
        "kind": "grey",
        "label": {
          "en": "Bottom height",
          "ru": "Нижняя высота"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "grey",
    "params": [
      {
        "id": "offset",
        "kind": "number",
        "label": {
          "en": "Offset",
          "ru": "Смещение"
        },
        "default": 0,
        "min": -1,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "softness",
        "kind": "number",
        "label": {
          "en": "Softness",
          "ru": "Мягкость"
        },
        "default": 0.1,
        "min": 0.001,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "float d=inG_top(uv)+p_offset-inG_bottom(uv);float v=smoothstep(-p_softness,p_softness,d);\noutColor=vec4(vec3(clamp(v,0.,1.)),1.);"
  },
  {
    "type": "normalRotation",
    "group": "surface",
    "label": {
      "en": "Normal rotation",
      "ru": "Поворот нормалей"
    },
    "hint": {
      "en": "Rotate texture coordinates and tangent normal vectors together.",
      "ru": "Совместный поворот координат и векторов нормалей."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Normal",
          "ru": "Нормаль"
        },
        "fallback": [
          0.5,
          0.5,
          1
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "angle",
        "kind": "number",
        "label": {
          "en": "Angle",
          "ru": "Угол"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      }
    ],
    "glsl": "float a=p_angle*PI/180.;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));vec3 n=inC_in(transpose(r)*(uv-.5)+.5).rgb*2.-1.;n.xy=r*n.xy;outColor=vec4(normalize(n+vec3(0.,0.,1e-6))*.5+.5,1.);"
  },
  {
    "type": "selectiveColorCorrection",
    "group": "colour",
    "label": {
      "en": "Selective color correction",
      "ru": "Выборочная коррекция цвета"
    },
    "hint": {
      "en": "Adjust hue, saturation and value near a selected hue.",
      "ru": "Коррекция оттенка, насыщенности и яркости выбранного цвета."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "target",
        "kind": "number",
        "label": {
          "en": "Target hue",
          "ru": "Целевой тон"
        },
        "default": 0,
        "min": 0,
        "max": 360,
        "step": 1
      },
      {
        "id": "range",
        "kind": "number",
        "label": {
          "en": "Hue range",
          "ru": "Диапазон тона"
        },
        "default": 45,
        "min": 1,
        "max": 180,
        "step": 1
      },
      {
        "id": "hue",
        "kind": "number",
        "label": {
          "en": "Hue shift",
          "ru": "Сдвиг тона"
        },
        "default": 0,
        "min": -180,
        "max": 180,
        "step": 1
      },
      {
        "id": "saturation",
        "kind": "number",
        "label": {
          "en": "Saturation shift",
          "ru": "Насыщенность"
        },
        "default": 0,
        "min": -1,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "value",
        "kind": "number",
        "label": {
          "en": "Value shift",
          "ru": "Яркость"
        },
        "default": 0,
        "min": -1,
        "max": 1,
        "step": 0.01
      }
    ],
    "glsl": "vec3 c=rgb2hsv(inC_in(uv).rgb);float d=abs(fract(c.x-p_target/360.+.5)-.5)*360.;float w=(1.-smoothstep(0.,p_range,d))*smoothstep(0.,.05,c.y);c.x=fract(c.x+p_hue*w/360.);c.yz=clamp(c.yz+vec2(p_saturation,p_value)*w,0.,1.);outColor=vec4(hsv2rgb(c),1.);"
  },
  {
    "type": "dither",
    "group": "colour",
    "label": {
      "en": "Dither",
      "ru": "Дизеринг"
    },
    "hint": {
      "en": "Quantize colors with ordered or seeded noise dithering.",
      "ru": "Квантование цвета с упорядоченным или случайным дизерингом."
    },
    "inputs": [
      {
        "id": "in",
        "kind": "color",
        "label": {
          "en": "Input",
          "ru": "Вход"
        },
        "fallback": [
          0.5,
          0.5,
          0.5
        ]
      }
    ],
    "output": "color",
    "params": [
      {
        "id": "levels",
        "kind": "int",
        "label": {
          "en": "Levels",
          "ru": "Уровни"
        },
        "default": 8,
        "min": 2,
        "max": 32
      },
      {
        "id": "grid",
        "kind": "int",
        "label": {
          "en": "Grid size",
          "ru": "Размер сетки"
        },
        "default": 256,
        "min": 4,
        "max": 2048
      },
      {
        "id": "amount",
        "kind": "number",
        "label": {
          "en": "Amount",
          "ru": "Сила"
        },
        "default": 0.5,
        "min": 0,
        "max": 1,
        "step": 0.01
      },
      {
        "id": "ordered",
        "kind": "bool",
        "label": {
          "en": "Ordered",
          "ru": "Упорядоченный"
        },
        "default": true
      },
      {
        "id": "seed",
        "kind": "seed",
        "label": {
          "en": "Seed",
          "ru": "Зерно"
        },
        "default": 0
      }
    ],
    "glsl": "vec2 q=floor(uv*p_grid);vec2 f=mod(q,2.);float b=mod(f.x+f.y,2.)*2.+f.y;float t=mix(hash12(q+seedv(p_seed)),(b+.5)/4.,p_ordered)-.5;float k=p_levels-1.;outColor=vec4(clamp(floor(inC_in(uv).rgb*k+.5+t*p_amount)/k,0.,1.),1.);"
  }
];
