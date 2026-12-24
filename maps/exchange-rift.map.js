// Built with the map builder. Edit it there, over MCP, or by hand.
export default {
  "format": "fireteam.map/1",
  "id": "exchange-rift",
  "name": "Exchange Corner, consumed",
  "skin": "rift",
  "width": 56,
  "depth": 40,
  "surface": "paving",
  "lighting": "night",
  "ground": [
    {"id":"garden","shape":"box","x":3,"y":2,"w":9,"d":6,"corner":1.5,"surface":"lawn","h":0.16},
    {"id":"court","shape":"round","x":47.5,"y":36.5,"r":5.5,"surface":"concrete","h":0.2}
  ],
  "roads": [
    {"id":"main","path":[[-3,31],[14,31],[26,29],[38,25],[59,25]],"width":8,"walk":2.6},
    {"id":"side","path":[[33,27],[33,14],[35,-3]],"width":6.5,"walk":2}
  ],
  "buildings": [
    {
      "id": "exchange",
      "name": "Exchange",
      "x": 13,
      "y": 6,
      "material": "brick",
      "skin": "brick",
      "levels": [{"height":4},{"height":3.2},{"height":3.2}],
      "blocks": [
        {"id":"hall","shape":"box","w":13,"d":11,"x":0,"y":0,"from":0,"to":1},
        {"id":"wing","shape":"box","w":7,"d":7,"x":-5,"y":4,"from":0,"to":0},
        {"id":"tower","shape":"round","x":12,"y":10,"r":4,"from":0,"to":2}
      ],
      "openings": [
        {"kind":"curtain","block":"hall","side":"s","at":0.27,"id":"o1"},
        {"kind":"double_door","block":"hall","side":"s","at":0.52,"id":"o2"},
        {"kind":"wide_window","block":"hall","side":"n","at":0.25,"id":"o3"},
        {"kind":"door","block":"hall","side":"n","at":0.7,"id":"o4"},
        {"kind":"window","block":"hall","side":"e","at":0.2,"id":"o5"},
        {"kind":"tall_window","block":"tower","angle":70,"id":"o6"},
        {"kind":"tall_window","block":"tower","angle":20,"id":"o7"},
        {"kind":"wide_window","block":"tower","angle":45,"level":1,"id":"o8"},
        {"kind":"wide_window","block":"tower","angle":45,"level":2,"id":"o9"},
        {"kind":"window","block":"tower","angle":-60,"level":2,"id":"o10"},
        {"kind":"window","block":"tower","angle":120,"level":2,"id":"o11"},
        {"kind":"door","block":"wing","side":"s","at":0.4,"id":"o12"},
        {"kind":"window","block":"wing","side":"w","at":0.3,"id":"o13"},
        {"kind":"window","block":"wing","side":"w","at":0.75,"id":"o14"},
        {"kind":"window","block":"hall","side":"s","at":0.15,"level":1,"id":"o15"},
        {"kind":"window","block":"hall","side":"s","at":0.38,"level":1,"id":"o16"},
        {"kind":"window","block":"hall","side":"n","at":0.2,"level":1,"id":"o17"},
        {"kind":"window","block":"hall","side":"n","at":0.5,"level":1,"id":"o18"},
        {"kind":"window","block":"hall","side":"e","at":0.25,"level":1,"id":"o19"},
        {"kind":"door","block":"hall","side":"w","at":0.62,"level":1,"id":"o20"},
        {"kind":"door","block":"tower","angle":200,"level":2,"id":"o21"}
      ],
      "walls": [
        {"id":"back","path":[[0.2,4],[8,4]],"level":0,"openings":[{"kind":"door","at":0.7}]},
        {"id":"office","path":[[8.5,0.2],[8.5,3.4]],"level":1,"openings":[{"kind":"door","at":0.6}]},
        {
          "id": "curve",
          "path": [[8.5,3.4],[12.8,5]],
          "bulge": -0.7,
          "level": 1,
          "openings": [{"kind":"arch","at":0.5,"w":1.6}]
        }
      ],
      "stairs": [
        {"id":"main","x":1.6,"y":1,"yaw":0,"level":0,"width":1.5},
        {"id":"spiral","kind":"spiral","x":12,"y":10,"level":1,"yaw":180}
      ],
      "hatches": [{"id":"atrium","shape":"round","x":3.6,"y":8,"r":1.9,"level":1}],
      "ladders": [{"id":"l1","x":-5.15,"y":9.5,"yaw":0,"h1":4.2}],
      "decks": [{"id":"balcony","shape":"box","x":3.6,"y":11,"w":5,"d":1.8,"corner":0.6,"level":1}],
      "roof": {"kind":"flat","parapet":0.95},
      "props": [
        {"kind":"counter","x":4.5,"y":5.4,"id":"p1"},
        {"kind":"sofa","x":3,"y":9.6,"yaw":0,"id":"p2"},
        {"kind":"shelving","x":-2,"y":6,"id":"p3"},
        {"kind":"shelving","x":-2,"y":8.4,"id":"p4"},
        {"kind":"pallets","x":8.9,"y":1,"id":"p5"},
        {"kind":"desk","x":2.5,"y":3.6,"level":1,"id":"p6"},
        {"kind":"desk","x":6,"y":4.6,"level":1,"id":"p7"},
        {"kind":"bookcase","x":10.4,"y":0.5,"level":1,"id":"p8"},
        {"kind":"servers","x":11.6,"y":2.4,"yaw":90,"level":1,"id":"p9"},
        {"kind":"plant","x":1,"y":10.2,"id":"p10"},
        {"kind":"table","x":14,"y":12,"level":1,"id":"p11"},
        {"kind":"ceiling_lamp","x":7,"y":8,"h":3.2,"id":"p12"},
        {"kind":"hvac","x":3.5,"y":2.5,"h":7.4,"id":"p13"},
        {"kind":"vent","x":8,"y":8,"h":7.4,"id":"p14"},
        {"kind":"crates","x":-3,"y":8.5,"h":4.2,"id":"p15"},
        {"kind":"crystal","x":8,"y":2,"scale":1.2,"id":"p16"}
      ]
    },
    {
      "id": "depot",
      "name": "Depot",
      "x": 39,
      "y": 5,
      "rot": 0,
      "material": "metal",
      "skin": "industrial",
      "levels": [{"height":5.4}],
      "blocks": [
        {"id":"shed","shape":"box","w":15,"d":11,"x":0,"y":0},
        {"id":"annex","shape":"box","w":6,"d":5,"x":-3,"y":9,"corner":1.4}
      ],
      "openings": [
        {"kind":"roller","block":"shed","side":"s","at":0.62,"id":"o1"},
        {"kind":"roller","block":"shed","side":"e","at":0.5,"id":"o2"},
        {"kind":"strip","block":"shed","side":"n","at":0.25,"sill":3.4,"id":"o3"},
        {"kind":"strip","block":"shed","side":"n","at":0.7,"sill":3.4,"id":"o4"},
        {"kind":"door","block":"annex","side":"w","at":0.5,"id":"o5"},
        {"kind":"window","block":"annex","side":"s","at":0.5,"id":"o6"},
        {"kind":"door","block":"shed","side":"w","at":0.3,"id":"o7"}
      ],
      "decks": [{"id":"mezz","shape":"box","x":0.3,"y":0.3,"w":5.2,"d":10.2,"h":2.9}],
      "stairs": [{"id":"m","x":8.8,"y":2,"yaw":180,"h0":0.2,"h1":2.9,"width":1.4,"open":true}],
      "roof": {"kind":"gable","along":"x","rise":2.2},
      "props": [
        {"kind":"rack","x":9,"y":5,"id":"p1"},
        {"kind":"rack","x":9,"y":8,"id":"p2"},
        {"kind":"pallets","x":12.8,"y":2,"id":"p3"},
        {"kind":"pallets","x":13,"y":9.6,"id":"p4"},
        {"kind":"crates","x":4,"y":4,"yaw":90,"id":"p5"},
        {"kind":"console","x":3,"y":2,"h":2.9,"id":"p6"},
        {"kind":"lockers","x":2.6,"y":9.4,"h":2.9,"id":"p7"},
        {"kind":"barrel","x":6.6,"y":9.6,"id":"p8"}
      ]
    },
    {
      "id": "cafe",
      "name": "Rotunda cafe",
      "x": 44,
      "y": 32,
      "rot": -8,
      "material": "plaster",
      "skin": "civic",
      "levels": [{"height":3.6}],
      "blocks": [
        {"id":"round","shape":"round","x":0,"y":4,"r":4.2},
        {"id":"back","shape":"box","x":-9,"y":1,"w":7,"d":6}
      ],
      "openings": [
        {"kind":"glass_door","block":"round","angle":-60,"id":"o1"},
        {"kind":"wide_window","block":"round","angle":0,"id":"o2"},
        {"kind":"wide_window","block":"round","angle":60,"id":"o3"},
        {"kind":"tall_window","block":"round","angle":-110,"id":"o4"},
        {"kind":"door","block":"back","side":"w","at":0.5,"id":"o5"},
        {"kind":"window","block":"back","side":"n","at":0.4,"id":"o6"},
        {"kind":"window","block":"back","side":"s","at":0.4,"id":"o7"}
      ],
      "walls": [{"id":"w","path":[[-3.4,1.2],[-3.4,6.8]],"level":0,"openings":[{"kind":"arch","at":0.5}]}],
      "roof": {"kind":"dome","rise":2.4},
      "props": [
        {"kind":"checkout","x":0,"y":4,"id":"p1"},
        {"kind":"table","x":1.6,"y":6,"id":"p2"},
        {"kind":"kitchen","x":-6.5,"y":1.6,"id":"p3"},
        {"kind":"fridge","x":-8.3,"y":2,"id":"p4"}
      ]
    }
  ],
  "props": [
    {"kind":"sedan","x":8,"y":29.4,"yaw":0,"id":"p1"},
    {"kind":"pickup","x":24,"y":31.6,"yaw":170,"id":"p2"},
    {"kind":"sedan","x":44,"y":23.4,"yaw":0,"id":"p3"},
    {"kind":"bus","x":31.7,"y":8,"yaw":92,"id":"p4"},
    {"kind":"barrier_long","x":18,"y":27.2,"yaw":-4,"id":"p5"},
    {"kind":"barrier","x":21.4,"y":26.4,"yaw":-10,"id":"p6"},
    {"kind":"planter","x":10.5,"y":26.6,"yaw":0,"id":"p7"},
    {"kind":"planter","x":28.5,"y":22.6,"yaw":-20,"id":"p8"},
    {"kind":"sandbags","x":37.8,"y":19.5,"yaw":90,"id":"p9"},
    {"kind":"sandbags","x":36.6,"y":21.6,"yaw":25,"id":"p10"},
    {"kind":"dumpster","x":10,"y":17.6,"yaw":0,"id":"p11"},
    {"kind":"bench","x":6,"y":9.5,"yaw":0,"id":"p12"},
    {"kind":"tree","x":5,"y":4.5,"yaw":0,"id":"p13"},
    {"kind":"tree","x":9.6,"y":6,"yaw":0,"id":"p14"},
    {"kind":"hedge","x":7.4,"y":8.2,"yaw":0,"id":"p15"},
    {"kind":"hedge","x":4.2,"y":8.2,"yaw":0,"id":"p16"},
    {"kind":"bin","x":12.4,"y":19.6,"yaw":0,"id":"p17"},
    {"kind":"container","x":48,"y":19,"yaw":8,"id":"p18"},
    {"kind":"crates","x":43,"y":18.4,"yaw":0,"id":"p19"},
    {"kind":"barrel","x":45.2,"y":18.2,"yaw":0,"id":"p20"},
    {"kind":"barrier","x":51.5,"y":28.8,"yaw":0,"id":"p21"},
    {"kind":"planter","x":38,"y":29.6,"yaw":-14,"id":"p22"},
    {"kind":"bus_stop","x":20.4,"y":35.6,"yaw":176,"id":"p23"},
    {"kind":"boulder","x":4,"y":35,"yaw":0,"id":"p24"},
    {"kind":"tree","x":26,"y":36.5,"yaw":0,"id":"p25"},
    {"kind":"tree","x":12,"y":36,"yaw":0,"id":"p26"},
    {"kind":"barrier_long","x":30,"y":34.2,"yaw":-20,"id":"p27"},
    {"kind":"streetlight","x":14.5,"y":26,"yaw":180,"id":"p28"},
    {"kind":"streetlight","x":29.4,"y":21.4,"yaw":135,"id":"p29"},
    {"kind":"streetlight","x":40.4,"y":20,"yaw":180,"id":"p30"},
    {"kind":"streetlight","x":52,"y":20.6,"yaw":180,"id":"p31"},
    {"kind":"streetlight","x":22,"y":34.8,"yaw":-10,"id":"p32"},
    {"kind":"park_lamp","x":8,"y":3,"yaw":0,"id":"p33"},
    {"kind":"park_lamp","x":47,"y":28.6,"yaw":0,"id":"p34"},
    {"kind":"hydrant","x":28.7,"y":16,"yaw":0,"id":"p35"},
    {"kind":"stop_sign","x":37.8,"y":22,"yaw":90,"id":"p36"},
    {"kind":"shrub","x":2.6,"y":3,"yaw":0,"id":"p37"},
    {"kind":"shrub","x":10.8,"y":3,"yaw":0,"id":"p38"},
    {"kind":"debris","x":34,"y":18,"yaw":0,"id":"p39"},
    {"kind":"crystal","x":23,"y":24.6,"id":"p40"},
    {"kind":"crystal","x":40,"y":33,"yaw":40,"id":"p41"}
  ],
  "lights": [],
  "spawns": {"player":[[3.5,24.5]],"enemy":[]},
  "objective": {"kind":"eliminate","text":"Clear the area."},
  "theme": "Rift",
  "plot": "downtown",
  "text": "The same streets after the rift took them: only the skin and a few crystals differ."
};
