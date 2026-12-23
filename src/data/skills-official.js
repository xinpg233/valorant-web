// 官方特工技能资料：技能中文名/官方描述来自 valorant-api（zh-CN），数值来自 wiki.playvalorant.com 各技能页 Infobox/Stats
// 由抓取脚本生成，供游戏内技能说明与数值校准使用
export const OFFICIAL_SKILLS = {
 "gekko": {
  "en": "Gekko",
  "cn": "盖可",
  "slots": {
   "c": {
    "en": "Mosh Pit",
    "cn": "嗨爆全场",
    "desc": "【装备】宠物嗨宝。按【射击】将其掷出。按【辅助射击】可轻抛。落地后，嗨宝会生成一片区域，持续造成少量伤害，随后爆炸，对其中的所有玩家造成大量伤害。 技能失效后，嗨宝将变回球体。",
    "creds": 250,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.9 seconds",
     "Unequip time": "0.85 seconds",
     "Radii": "Inner: 5.5 meters; Outer: 6.2 meters",
     "Windup": "3 seconds",
     "rowspan=2| Damage": "'''DoT'''; 1 per tick; Total 30 damage",
     "'''Explosion'''; Inner radius: 50 per tick; Outer radius: 25 per tick; Total 150/75 damage": "Game files",
     "rowspan=2| Ticks/Tick rate": "'''DoT'''; 1 every 0.1 seconds; Total 30 ticks"
    }
   },
   "q": {
    "en": "Wingman",
    "cn": "顽皮搭档",
    "desc": "【装备】可被摧毁的宠物皮蛋。按【射击】将其放出。皮蛋会追击看到的首名敌人，并在碰撞时造成震荡。按【辅助射击】派皮蛋前往指定的爆能器部署区，部署或拆除爆能器。 技能失效后，皮蛋将变回球体。",
    "creds": 300,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.9 seconds",
     "Unequip time": "0.4 seconds",
     "Run speed": "6.3 meters/second",
     "Search duration": "5 seconds",
     "Max detection cone distance": "15 meters",
     "Detection cone angle": "90°; (either side of the direction Wingman is looking in)"
    }
   },
   "e": {
    "en": "Dizzy",
    "cn": "炫晕光波",
    "desc": "【装备】可被摧毁的宠物丢丢。按【射击】将其掷出。丢丢会向视线内的敌人发射电浆，将其致盲。 技能失效后，丢丢将变回球体。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.9 seconds",
     "Unequip time": "0.85 seconds",
     "Activation windup": "0.65 seconds",
     "Blind windup on target acquisition": "0.35 seconds",
     "Effective active duration": "1 second",
     "Max detection distance": "45 meters",
     "Plasma explosion radius on target": "2.5 meters",
     "Plasma blind duration": "Total 2 seconds; 1 second at max potency; 1 second to fade away"
    }
   },
   "x": {
    "en": "Thrash",
    "cn": "无敌超鲨",
    "desc": "【装备】可被摧毁的宠物鲨鲨。按【射击】进行操控。再次按【射击】可让鲨鲨向前冲刺并爆炸，束缚范围内的所有玩家。冲刺期间按【射击】可提前引爆。 鲨鲨只能变回球体一次。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.9 seconds",
     "Deployment duration": "0.6 seconds",
     "Max vision radius": "20 meters",
     "Speed": "11.22 meters/second",
     "Search duration": "6 seconds",
     "Lunge distance": "13 meters",
     "Lunge duration": "0.8 seconds",
     "Lunge radius": "5 meters",
     "Detain duration": "6 seconds",
     "Unequip time": "0.7 seconds",
     "Vision restoration duration": "1.5 seconds"
    }
   }
  }
 },
 "fade": {
  "en": "Fade",
  "cn": "黑梦",
  "slots": {
   "c": {
    "en": "Prowler",
    "cn": "黯兽",
    "desc": "【装备】可被摧毁的黯兽。按【射击】将其放出。【按住射击】可使其朝你准星的方向移动。黯兽会追击看到的首名敌人或追踪魇迹，并在碰撞时造成视野收缩。",
    "creds": 250,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "1.1 seconds",
     "Unequip time": "0.7 seconds",
     "Search duration": "2.5 seconds",
     "Detection distance": "15 meters (Agent); 10 meters (Terror Trail)",
     "Travel speeds": "10 meters/second (Initial); 12 meters/second (Agent detected); 15 meters/second (Terror Trail detected)",
     "Proximity needed to target to nearsight": "2.5 meters",
     "Windup time": "0.6 seconds",
     "Nearsight duration": "2.75 seconds",
     "Nearsight vision radius": "7 meters"
    }
   },
   "q": {
    "en": "Seize",
    "cn": "幽爪",
    "desc": "【装备】幽爪。按【射击】将其掷出。【再次激活】可使其提前下落。落地后，捆缚敌人，并对其施加致聋和腐坏效果。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Maximum air time": "1.5 seconds",
     "Windup": "0.7 seconds",
     "Decay stats": "75 HP; Health restored over 5 seconds",
     "Zone radius": "6.58 meters",
     "Zone Duration": "4.5 seconds"
    }
   },
   "e": {
    "en": "Haunt",
    "cn": "诡眼",
    "desc": "【装备】可被摧毁的诡眼。按【射击】将其掷出。【再次激活】可使其提前下落。落地后，标记并揭露技能范围及其视线范围内的所有敌人。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.85 seconds",
     "Unequip time": "0.7 seconds",
     "Maximum air time": "1.5 seconds",
     "Windup": "0.825 seconds",
     "Radius": "30 meters",
     "Eye duration": "1.5 seconds",
     "Trail duration": "12 seconds"
    }
   },
   "x": {
    "en": "Nightfall",
    "cn": "夜临",
    "desc": "【装备】夜临。按【射击】向前释放一道能量波，标记敌人，并对其施加致聋和腐坏效果。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.7 seconds",
     "Area size": "40-meter length; 20-meter width",
     "Windup": "0.6 seconds",
     "Unequip time": "1 second",
     "Ticks/Tick Rate": "1 every 0.355 seconds; Total 10 ticks",
     "Debuff duration": "8 seconds",
     "Decay Stats": "80 HP"
    }
   }
  }
 },
 "breach": {
  "en": "Breach",
  "cn": "铁臂",
  "slots": {
   "c": {
    "en": "Aftershock",
    "cn": "剧震余波",
    "desc": "【装备】剧震余波。按【射击】可透过墙壁引发一次爆破，对范围内的所有玩家造成大量伤害。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.9 seconds",
     "Max deploy distance": "35 meters",
     "Unequip time": "0.7 seconds",
     "Cylinder size": "10 meter length",
     "Windup time": "2.2 seconds",
     "Damage": "80 per tick; Total 160",
     "Ticks/Tick Rate": "1 every 0.6 seconds; Total 2 ticks"
    }
   },
   "q": {
    "en": "Flashpoint",
    "cn": "闪点爆破",
    "desc": "【装备】闪点爆破。按【射击】可透过墙壁引发一次爆破，致盲所有目击爆破点的玩家。",
    "creds": 250,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Equip time": "1.1 seconds",
     "Max deploy distance": "35 meters",
     "Max wall penetration depth": "10 meters",
     "Unequip time": "0.7 seconds",
     "Windup time": "0.5 seconds",
     "Max blind duration": "2.25 seconds"
    }
   },
   "e": {
    "en": "Fault Line",
    "cn": "山崩地陷",
    "desc": "【装备】山崩地陷。【按住射击】可增加射程。【松开】可引爆一片区域，使范围内的所有玩家受到震荡。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Area size": "8 to 56-meter length, depending on charge time",
     "Distance between Breach and AoE": "8 meters",
     "Time required to fully charge": "1 second",
     "Unequip time": "0.7 seconds",
     "Windup time": "1.1 seconds",
     "Concuss duration": "2.5 seconds"
    }
   },
   "x": {
    "en": "Rolling Thunder",
    "cn": "惊雷卷地",
    "desc": "【装备】惊雷卷地。按【射击】向前释放一道地震波，击飞和震荡范围内的所有玩家。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1.1 seconds",
     "Channel time": "0.6 seconds",
     "Unequip time": "0.4 seconds",
     "Area size": "32-meter length",
     "Distance between Breach and AoE": "8 meters",
     "Blast delay": "0.6 seconds",
     "Ticks/Tick Rate": "1 every 0.255 seconds; Total 8 ticks",
     "Displacement Distance": "7 meters",
     "Concuss duration": "4 seconds"
    }
   }
  }
 },
 "deadlock": {
  "en": "Deadlock",
  "cn": "钢锁",
  "slots": {
   "c": {
    "en": "Barrier Mesh",
    "cn": "阻域屏障",
    "desc": "【装备】阻域屏障。按【射击】将其掷出。落地后，生成可被摧毁的节点，并在短暂延迟后加固。这些节点会形成屏障，阻挡玩家移动。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1 second",
     "Time taken to fortify": "3 seconds (Begins on impact with ground)",
     "Barrier lengths": "10 meters",
     "Duration": "Total 30 seconds (Includes deploy time); Begins to decay after 25 seconds"
    }
   },
   "q": {
    "en": "Sonic Sensor",
    "cn": "声感陷阱",
    "desc": "【装备】可被摧毁的声感陷阱。按【射击】进行部署。探测到附近敌人发出的噪音时触发，生成一片区域，对其中的所有玩家造成震荡效果。声感陷阱会在放置后进入隐形状态。 此道具可以被回收。",
    "creds": 200,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy distance": "14 meters",
     "Max deploy height": "4.5 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1.75 seconds",
     "Area": "9-meter length; 8-meter width; 2-meter depth",
     "Windup": "0.5 seconds",
     "Concuss duration": "2.5 seconds"
    }
   },
   "e": {
    "en": "GravNet",
    "cn": "重力捕网",
    "desc": "【装备】重力捕网。按【射击】将其掷出。按【辅助射击】可轻抛。落地时爆炸，迫使范围内的所有玩家蹲伏并减慢移动速度，持续至移除捕网为止。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Windup": "0.4 seconds",
     "Radius": "6.5 meters",
     "Slow amount": "70%",
     "Net removal channel time": "1.5 seconds"
    }
   },
   "x": {
    "en": "Annihilation",
    "cn": "断魂索道",
    "desc": "【装备】断魂索道。按【射击】释放进行捕获，将命中的首个敌人包裹在一个可被摧毁的茧里，并拖拽目标沿一条索道移动。如果茧没有被摧毁，目标将受到致命伤害。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1.1 seconds",
     "Reequip time": "0.7 seconds",
     "Max duration": "10 seconds; (including Equip time)",
     "Pulse radius": "3 meters",
     "Pulse speed": "82.5 meters/second",
     "Maximum pulse travel distance": "40 meters",
     "Pulse radius at path end": "6.5 meters",
     "Windup time": "0.5 seconds",
     "Self-knockback distance": "1.5 meters",
     "Unequip time": "0.25 seconds",
     "Cocoon duration": "7 seconds"
    }
   }
  }
 },
 "tejo": {
  "en": "Tejo",
  "cn": "钛狐",
  "slots": {
   "c": {
    "en": "Stealth Drone",
    "cn": "潜袭爬虫",
    "desc": "【装备】可被摧毁的潜袭爬虫。按【射击】进行操控。再次按【射击】，可揭露并压制技能范围及其视线范围内的附近敌人。",
    "creds": 400,
    "uses": 1,
    "key": "D",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy length": "6 meters",
     "Deploy time": "0.3 seconds",
     "Vision radius": "18 meters",
     "Vision cone angle": "60°; (either side of the direction Stealth Drone is looking in)",
     "Detection radius": "18 meters",
     "Re-stealth timer": "2 seconds",
     "Duration": "6 seconds",
     "Windup time": "0.4 seconds",
     "Unequip time": "0.5 seconds",
     "Detonation radius": "16 meters",
     "Pulse velocity": "16 meters over 0.7 seconds",
     "Suppress duration": "8 seconds"
    }
   },
   "q": {
    "en": "Special Delivery",
    "cn": "特快专递",
    "desc": "【装备】特快专递。按【射击】发射。按【辅助射击】发射并使其弹跳一次。触碰到任意表面后爆炸，震荡范围内的所有玩家并造成伤害。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.5 seconds",
     "Unequip time": "0.4 seconds",
     "Max projectile duration": "3 seconds",
     "Radii": "1.25 meters (Inner); 5.25 meters (Outer)",
     "Windup time": "0.9 seconds"
    }
   },
   "e": {
    "en": "Guided Salvo",
    "cn": "精准投放",
    "desc": "【装备】战术地图。按【射击】设定位置。按【辅助射击】发射导弹，导弹抵达目标位置后持续释放脉冲，对范围内的所有玩家造成伤害。",
    "creds": 150,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.7 seconds",
     "Max deploy distance": "45 meters",
     "Unequip time": "0.92 seconds",
     "Flight altitude": "2 meters",
     "Radii": "Inner: 2.5 meters; Outer: 4.5 meters",
     "Windup time": "1.25 seconds",
     "Damage": "Inner radius: 65 per tick; Outer radius: 50 per tick; Total 195/150 damage; x0.5 multiplier to objects",
     "Ticks/Tick Rate": "1 every 0.8 seconds; Total 3 ticks"
    }
   },
   "x": {
    "en": "Armageddon",
    "cn": "末日审判",
    "desc": "【装备】战术地图。按【射击】设置起点，调整方向后再次按【射击】，即可释放一道冲击波，对范围内的所有玩家造成大量伤害。按【辅助射击】可取消瞄准。",
    "creds": null,
    "uses": null,
    "key": "E",
    "stats": {
     "Equip time": "0.6 seconds",
     "Max deploy distance": "52.5 meters",
     "rowspan=3| Windup time": "Total 3.08 seconds",
     "0.33-second activation delay": "Game files",
     "Unequip time": "1 second",
     "Area size": "12-meter width; 2-meter length per segment; 16 segments, 32-meter total length",
     "Damage": "60 per tick",
     "rowspan=2| Detonation Ticks/Tick Rate per segment": "1 every 0.25 seconds",
     "Total 4 ticks": "In-game",
     "Delay between successive segment detonations": "0.25 seconds"
    }
   }
  }
 },
 "raze": {
  "en": "Raze",
  "cn": "雷兹",
  "slots": {
   "c": {
    "en": "Boom Bot",
    "cn": "花车巡游",
    "desc": "【装备】可被摧毁的花车巡游。按【射击】将其放出。追击看到的首名敌人，并在碰撞时爆炸，对敌人造成伤害。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "1.1 seconds",
     "Deploy time": "0.7 seconds",
     "Unequip time": "0 seconds",
     "Duration": "5 seconds; (Includes Deploy time)",
     "Max detection cone distance": "15 meters",
     "Proximity to target needed to explode": "2.5 meters",
     "Windup time": "0.6 seconds",
     "Radii": "2 meters (Inner); 6 meters (Outer)",
     "Damage": "30-80; 150 in Escalation; x2.5 multiplier to objects; (Minimum Outer radius damage to Inner radius damage)"
    }
   },
   "q": {
    "en": "Blast Pack",
    "cn": "惊喜翻腾",
    "desc": "【立即】投掷可被摧毁的惊喜翻腾，可粘附在物体表面，并在短暂延迟后完全就绪。【再次激活】即可将其引爆，击退命中的所有目标。 完全就绪后，惊喜翻腾还会对敌人造成伤害。",
    "creds": 200,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Unequip time": "0.7 seconds",
     "Max duration": "5 seconds",
     "Radii": "2 meters (Inner); 5 meters (Outer)",
     "Time needed to arm": "1.5 seconds",
     "rowspan=3| Damage": "No damage before arming",
     "20-50 after arming; (Minimum Outer radius damage to Inner radius damage)": "Range's training bot &"
    }
   },
   "e": {
    "en": "Paint Shells",
    "cn": "彩雷飞溅",
    "desc": "【装备】彩雷飞溅。按【射击】将其掷出。按【辅助射击】可轻抛。短暂延迟后爆炸，造成伤害并生成子榴弹，每颗子榴弹也会对范围内所有玩家造成伤害。 每击败两名敌人，可重置充能。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Windup times": "2.25 seconds (Initial grenade); 0.667 seconds (Sub-munitions)",
     "rowspan=2| Radii": "2.5 meters (Inner)",
     "Damage": "1-55; (Minimum Outer radius damage to Inner radius damage)"
    }
   },
   "x": {
    "en": "Showstopper",
    "cn": "晚安焰火",
    "desc": "【立即】准备晚安焰火。按【射击】发射。触碰到任意表面后爆炸，对范围内所有玩家造成大量伤害。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1.4 seconds",
     "Reequip time": "0.7 seconds",
     "Max duration": "10 seconds; (including Equip time)",
     "Radii": "4 meters (Inner); 7 meters (Outer)",
     "Damage": "30-150; (Minimum Outer radius damage to Inner radius damage); x10 multiplier to objects",
     "Unequip time": "0.4 seconds"
    }
   }
  }
 },
 "chamber": {
  "en": "Chamber",
  "cn": "尚勃勒",
  "slots": {
   "c": {
    "en": "Trademark",
    "cn": "贵宾限行",
    "desc": "【装备】可被摧毁的贵宾限行。按【射击】进行部署。附近范围内出现可见的敌人时触发，生成一片使所有玩家减速的区域。 此道具可以被召回。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "1 second",
     "Max cast radius": "12 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "2 seconds",
     "Proximity radius to remain active": "50 meters",
     "Search radius": "10 meters",
     "Recall duration": "0.75 seconds",
     "Windup time": "0.9 seconds",
     "Slow radius": "6 meters",
     "Slow duration": "4 seconds"
    }
   },
   "q": {
    "en": "Headhunter",
    "cn": "金牌猎头",
    "desc": "【装备】金牌猎头。按【射击】开火。按【辅助射击】开镜瞄准。",
    "creds": 100,
    "uses": 8,
    "key": "Q",
    "stats": {
     "Equip time": "0.3 seconds",
     "Ammunition": "8 rounds max.; (4 rounds max. in Spike Rush); No reserve",
     "Damage": "159 Head; 55 Body; 46 Legs",
     "Damage multipliers": "Headshot: x2.9Leg shot: x0.85",
     "Fire mode": "Semi",
     "Fire rate": "4 per second; 1 every 0.25 seconds",
     "Wall penetration": "High",
     "ADS Zoom": "x1.5",
     "Unequip time; (out of ammo)": "0.5 seconds"
    }
   },
   "e": {
    "en": "Rendezvous",
    "cn": "闪转自如",
    "desc": "【装备】可被摧毁的闪转自如。按【射击】进行部署。处于范围内时，【再次激活】可立即传送到其位置。 此道具可以被召回。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max cast distance": "8.5 meters",
     "Unequip time": "0.6 seconds",
     "Anchor radius": "18 meters",
     "Teleport duration": "Total duration: 1.3 seconds; 0.1-second windup; 1.2-second arrival at anchor",
     "Audio cue radius": "42.5 meters",
     "Recall time": "0.7 seconds"
    }
   },
   "x": {
    "en": "Tour De Force",
    "cn": "孤高火力",
    "desc": "【激活】后可召唤一把狙击枪，命中上半身时可造成致命伤害。 按【射击】开火。可使用【辅助射击】开镜瞄准。击败敌人时，会生成一片使所有玩家减速的区域。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Initial summon time": "2.3 seconds",
     "Equip time": "0.667 seconds",
     "Ammunition": "5 rounds; No reserve",
     "Damage": "150",
     "Damage multipliers": "Headshot: x1.7; Leg shot: x0.85",
     "Fire mode": "Semi",
     "Fire rate": "0.9 per second; 1 every 1.111 seconds",
     "Wall penetration": "High",
     "ADS Zoom": "2.5x - 5x",
     "Slow radius": "6 meters",
     "Slow duration": "4 seconds",
     "Unequip time; (out of ammo)": "1 second"
    }
   }
  }
 },
 "ko": {
  "en": "KAY/O",
  "cn": "K/O",
  "slots": {
   "c": {
    "en": "FRAG/ment",
    "cn": "碎片溢出",
    "desc": "【装备】碎片溢出。按【射击】将其掷出。按【辅助射击】可轻抛。落地时爆炸，持续对范围内的所有玩家造成伤害。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.7 seconds",
     "Unequip time": "0.6 seconds",
     "Windup": "0.5 seconds",
     "Radii": "1 meter (Inner)",
     "Damage": "25-60 per tick; Total 100-240; (Minimum Outer radius damage to Inner radius damage)",
     "Ticks/Tick Rate": "1 every 1 second",
     "Total 4 ticks": "Range's training bot",
     "Duration": "4 seconds"
    }
   },
   "q": {
    "en": "FLASH/drive",
    "cn": "闪存过载",
    "desc": "【装备】闪存过载。按【射击】将其掷出。按【辅助射击】可轻抛。短暂延迟后引爆，致盲所有目击它的玩家。",
    "creds": 250,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.6 seconds",
     "Windup time on bounce": "0.8 seconds (Primary fire); (max windup time not affected)",
     "Max windup time": "1.6 seconds (Primary fire); 1 second (Alt fire)",
     "Telegraph windup time": "0.3 seconds",
     " Max blind duration": "2.25 seconds ",
     "1.5 seconds (Alt fire)": "-->"
    }
   },
   "e": {
    "en": "ZERO/point",
    "cn": "零点嗅探",
    "desc": "【装备】可被摧毁的零点嗅探。按【射击】将其掷出。触碰到任意表面后释放脉冲，压制范围内的敌人。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.5 seconds",
     "Radius": "15 meters",
     "Windup": "1 second",
     "Suppression duration": "8 seconds"
    }
   },
   "x": {
    "en": "NULL/cmd",
    "cn": "无效命令",
    "desc": "【立即】进入超载状态并持续释放脉冲，压制范围内的敌人。 超载期间，获得作战强化状态。K/O在受到致命伤害时会被击倒，并能重启再战。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Windup time": "1 second",
     "Radius": "42.5 meters",
     "Buffs": "+10% Fire rate; +10% Reload speed; +10% Recovery speed; +10% Equip speed",
     "Suppression duration": "4 seconds",
     "rowspan=\"2\" | Ticks/Tick Rate": "1 every 3 seconds"
    }
   }
  }
 },
 "skye": {
  "en": "Skye",
  "cn": "斯凯",
  "slots": {
   "c": {
    "en": "Regrowth",
    "cn": "愈生之息",
    "desc": "【装备】愈生之息。【按住射击】可治疗技能范围内且在视线内的队友。治疗池储量有限。 无法治疗自己。",
    "creds": 150,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.5 seconds",
     "Radius": "18 meters",
     "Healing": "1 per tick; Total 100",
     "Tick/Tick rate": "20 per second; 1 every 0.05 seconds; Total 100 ticks",
     "Healing pool": "100 HP",
     "Unequip time": "0.7 seconds"
    }
   },
   "q": {
    "en": "Trailblazer",
    "cn": "辟林之虎",
    "desc": "【装备】可被摧毁的辟林之虎。按【射击】进行操控。再次按【射击】可使其向前扑出并爆炸，震荡范围内的所有玩家，并对直接命中的敌人造成伤害。",
    "creds": 300,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Deploy time": "0.18 seconds",
     "Vision radius": "22.5 meters",
     "Duration": "6 seconds",
     "Jump distance": "12 meters",
     "Explosion radius": "3.5 meters",
     "Damage": "30",
     "Concuss duration": "Minimum: 2.5 seconds",
     "Unequip time": "0.7 seconds"
    }
   },
   "e": {
    "en": "Guiding Light",
    "cn": "引路之隼",
    "desc": "【装备】引路之隼。按【射击】将其放出。【按住射击】可使其朝你准星的方向移动。【再次激活】即可将其引爆，致盲所有目击它的玩家。",
    "creds": 250,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.85 seconds",
     "Velocity": "18 meters per second",
     "Duration": "2 seconds",
     "Flash max duration windup time": "0.75 seconds",
     "Flash activation windup time": "0.3 seconds",
     "Max flash duration": "1-2.25 seconds; (based on duration windup)"
    }
   },
   "x": {
    "en": "Seekers",
    "cn": "追猎之灵",
    "desc": "【装备】可被摧毁的追猎之灵。按【射击】可派出最多三个追猎之灵。追猎之灵会追击距离最近的三名敌人，并在碰撞时使其视野收缩和减速。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.55 seconds",
     "Number of Seekers deployed": "3",
     "Max lifespan": "15 seconds",
     "Nearsight duration": "3 seconds",
     "Nearsight vision radius": "7.5 meters",
     "Slow duration": "5 seconds",
     "Slow potency": "60%"
    }
   }
  }
 },
 "cypher": {
  "en": "Cypher",
  "cn": "零",
  "slots": {
   "c": {
    "en": "Trapwire",
    "cn": "震慑绊线",
    "desc": "【装备】可被摧毁的震慑绊线。按【射击】可在两个物体表面之间布置一根绊线。震慑绊线会在放置后进入隐形状态。当敌人接触时触发，捆缚敌人，并在短暂延迟后激活，如果震慑绊线未被摧毁，则揭露敌人的位置。 此道具可以被回收。",
    "creds": 200,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy distance": "20 meters",
     "Max wire length": "15 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1.5 seconds",
     "Detection distance": "3 meters",
     "Recall duration": "0.5 seconds",
     "Triggered Slow duration": "1.25 seconds",
     "Windup time": "0.7 seconds",
     "Distance required to move away when affected": "4 meters",
     "Damage": "5",
     "Re-arm time": "2 seconds"
    }
   },
   "q": {
    "en": "Cyber Cage",
    "cn": "赛博囚笼",
    "desc": "【立即】投掷一个赛博囚笼。与其【互动】可生成一片阻碍视野的圆柱体，并在敌人与其接触时发出提示音。 此道具可在【购买阶段】回收。",
    "creds": 100,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Unequip time": "0.7 seconds",
     "Cylinder radius": "3.72 meters",
     "Duration": "Total duration: 7.25 seconds; 0.75-second formation time; 6 seconds at full size; 0.5-second deactivation time"
    }
   },
   "e": {
    "en": "Spycam",
    "cn": "战术监控",
    "desc": "【装备】可被摧毁的战术监控。按【射击】进行部署。战术监控会在放置后进入隐形状态。【再次激活】可进行操控。按【射击】发射一支定位镖，瞬时揭露命中的敌人，持续至定位镖被移除为止。 此道具可以被回收。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy distance": "20 meters",
     "Max deploy height": "4.5 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1.15 seconds",
     "rowspan=2| Detection radii": "Agent detecting cam while inactive: 8 meters",
     "Reveal ticks/tick Rate": "1 every 2 seconds; Continues indefinitely until dart removed",
     "Dart removal channel time": "1.85 seconds",
     "Dart cooldown": "6 seconds"
    }
   },
   "x": {
    "en": "Neural Theft",
    "cn": "神经取析",
    "desc": "对被击败的敌方玩家【激活】。短暂延迟后，瞬时揭露存活的敌人两次。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Max cast distance": "18 meters",
     "Unequip time": "1 second",
     "1st reveal windup time": "2 seconds",
     "2nd reveal windup time": "4 seconds"
    }
   }
  }
 },
 "sova": {
  "en": "Sova",
  "cn": "猎枭",
  "slots": {
   "c": {
    "en": "Owl Drone",
    "cn": "枭型无人机",
    "desc": "【装备】可被摧毁的枭型无人机。按【射击】进行操控。再次按【射击】，发射一支可持续揭露敌人的定位镖。",
    "creds": 400,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.9 seconds",
     "Deploy time": "0.25 seconds",
     "Duration": "7 seconds",
     "Reveal stats": "0.6-second reveal per ping",
     "Dart cooldown": "5 seconds",
     "Unequip time": "0.7 seconds"
    }
   },
   "q": {
    "en": "Shock Bolt",
    "cn": "雷击箭",
    "desc": "【装备】雷击箭。按【射击】射出箭矢，箭矢在触碰到任意表面后爆炸，对范围内的所有玩家造成伤害。【按住射击】可提升箭矢速度。按【辅助射击】可增加弹跳次数，最多两次。",
    "creds": 150,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Maximum bounces": "2",
     "Unequip time": "0.7 seconds",
     "Windup time": "0.4 seconds",
     "Radii": "1.5 meters (Inner); 4 meters (Outer)",
     "rowspan=2| Damage": "Minimum: 1"
    }
   },
   "e": {
    "en": "Recon Bolt",
    "cn": "寻敌箭",
    "desc": "【装备】可被摧毁的寻敌箭。按【射击】射出箭矢，持续揭露技能范围及其视线范围内的附近敌人。【按住射击】可提升箭矢速度。按【辅助射击】可增加弹跳次数，最多两次。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Maximum bounces": "2",
     "Unequip time": "0.7 seconds",
     "Windup time": "0.667 seconds",
     "Radius": "30 meters",
     "rowspan=2| Sonar pulses": "1 every 1.6 seconds",
     "Reveal duration": "0.75 seconds"
    }
   },
   "x": {
    "en": "Hunter's Fury",
    "cn": "狂猎之怒",
    "desc": "【装备】狂猎之怒。按【射击】向一片区域发射，造成伤害。最多可再次发射两次。 被命中的敌人会向猎枭揭露其位置。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.8 seconds",
     "Ammunition": "3 charges",
     "Max Duration": "6 seconds (Not including equip time)",
     "Windup time per charge": "1 second",
     "Fire rate": "1 every 2.125 seconds (including charge windup time)",
     "Self-knockback distance": "1.5 meters",
     "Cylinder size": "66 meter length; 1.76 meter radius",
     "Damage": "80",
     "Reveal duration": "1 second",
     "Unequip time": "1 second"
    }
   }
  }
 },
 "miks": {
  "en": "Miks",
  "cn": "迷核",
  "slots": {
   "c": {
    "en": "M-pulse",
    "cn": "电音脉冲",
    "desc": "【装备】可被摧毁的电音脉冲。按【辅助射击】可在震荡输出与治疗输出之间切换。按【射击】将其掷出。落地后会持续发出脉冲，对范围内的所有玩家施加所选效果。",
    "creds": 250,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.71 seconds",
     "Unequip time": "0.6 seconds",
     "Radius": "5.5 meters",
     "Pulses": "3",
     "Pulse rate": "0.5 pulses per second",
     "Windup to first pulse": "1 second",
     "Heal-over-time": "6.67 HP per second",
     "Pulse heal": "20 HP",
     "Max Concuss duration": "2 seconds"
    }
   },
   "q": {
    "en": "Harmonize",
    "cn": "共振谐律",
    "desc": "【装备】共振谐律。瞄准一名队友并按【射击】，为你和该队友提供作战强化和加速效果。激活期间，如果两名处于共振谐律状态的玩家均存活，则每次击败敌人都会刷新增益效果。按【辅助射击】对自己施放，无法刷新增益效果。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.3 seconds",
     "Cast time": "0.1 seconds",
     "Unequip time": "0.3 seconds",
     "Buffs": "+10% Equip speed; +10% Fire rate; +10% Reload speed; +10% Recovery speed; +10% Speed Boost",
     "Buff duration": "8 seconds"
    }
   },
   "e": {
    "en": "Waveform",
    "cn": "声波帷幕",
    "desc": "【装备】战术地图。按【射击】设定烟雾位置。按【辅助射击】施放烟雾。",
    "creds": 100,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.7 seconds",
     "Max cast range": "55.5 meters",
     "Unequip time": "0.6 seconds",
     "Windup time": "1 second",
     "Radius": "4.72 meters",
     "Duration": "16.75 seconds (includes 0.5-second formation time and 0.5-second expiration time); Expiration warning at 14.75 seconds"
    }
   },
   "x": {
    "en": "Bassquake",
    "cn": "音脉强袭",
    "desc": "【装备】音脉强袭。按【射击】向前释放一片区域，击退范围内的所有玩家，并对其造成致聋和减速效果。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1 seconds",
     "Channel time": "1.6 seconds",
     "Unequip time": "0.25 seconds",
     "Radius": "40 meters",
     "Angle": "60°",
     "Knockback distance": "5 meters",
     "Debuff duration": "8 seconds"
    }
   }
  }
 },
 "killjoy": {
  "en": "Killjoy",
  "cn": "奇乐",
  "slots": {
   "c": {
    "en": "Nanoswarm",
    "cn": "纳米蜂群",
    "desc": "【装备】可被摧毁的纳米蜂群。按【射击】将其掷出。按【辅助射击】可轻抛。纳米蜂群会在落地后进入隐形状态。与其【互动】会生成一片区域，对其中的所有玩家造成伤害。 此道具可在【购买阶段】回收。",
    "creds": 200,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.74 seconds",
     "Unequip time": "0.7 seconds",
     "Buy Phase pickup range": "4 meters",
     "Detection radius": "5.25 meters",
     "Activation windup time": "Total 1 second",
     "0.5-second damage delay": "Game files",
     "Radius": "4.5 meters"
    }
   },
   "q": {
    "en": "ALARMBOT",
    "cn": "自动哨兵",
    "desc": "【装备】可被摧毁的自动哨兵。按【射击】进行部署。自动哨兵会在放置后进入隐形状态。附近范围内出现可见的敌人时触发。自动哨兵会追击看到的首名敌人，引发爆炸并施加易伤效果。 此道具可以被召回。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.85 seconds",
     "Max deploy length": "10 meters",
     "Unequip time": "0.75 seconds",
     "Deploy time": "1.85 seconds",
     "Proximity radius to remain active": "40 meters",
     "rowspan=\"2\" | Detection radii": "Bot detecting enemies: 5.5 meters",
     "Movement speed": "22.5 meters per second",
     "Proximity to target needed to explode": "2 meters",
     "Windup time": "Total minimum: 1 second; 0.5-second alert phase; 0.5-second windup phase; (Duration further increased by travel time)",
     "Vulnerable duration": "4 seconds",
     "Reactivation time": "2 seconds"
    }
   },
   "e": {
    "en": "TURRET",
    "cn": "哨戒炮台",
    "desc": "【装备】可被摧毁的哨戒炮台。在此期间，可【再次激活】调转方向或【按住辅助射击】进行旋转。按【射击】进行部署。炮台会向视线内的敌人射击。 此道具可以被召回。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "1.1 seconds",
     "Max deploy length": "4.5 meters",
     "Unequip time": "0.7 seconds"
    }
   },
   "x": {
    "en": "Lockdown",
    "cn": "全面封锁",
    "desc": "【装备】可被摧毁的全面封锁。按【射击】进行部署。延迟后，束缚范围内的敌人。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy length": "0.5 meters",
     "Deploy time": "0.52 seconds",
     "Unequip time": "0.15 seconds",
     "Radius": "32.5 meters",
     "rowspan=2| Windup time": "13 seconds",
     "Detain duration": "8 seconds"
    }
   }
  }
 },
 "harbor": {
  "en": "Harbor",
  "cn": "海神",
  "slots": {
   "c": {
    "en": "Storm Surge",
    "cn": "乱涌",
    "desc": "【装备】乱涌。按【射击】将其掷出。落地时爆炸，对所有玩家造成视野收缩和减速效果。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Radius": "6 meters",
     "Windup time": "0.6 seconds",
     "Nearsight duration": "2 seconds",
     "Slow duration": "2 seconds"
    }
   },
   "q": {
    "en": "High Tide",
    "cn": "狂潮",
    "desc": "【装备】狂潮。按【射击】向前发射一道可阻挡视野的水墙，并使所有接触到的玩家减速。【按住射击】可使其朝你准星的方向移动。按【辅助射击】可提前中断。",
    "creds": 300,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.6 seconds",
     "Unequip time": "0.6 seconds",
     "Sphere Velocity": "25 meters/second",
     "Maximum bend": "180 degrees/second",
     "Travel distance": "60 meters",
     "Wall Height": "8 meters",
     "Duration": "15 seconds",
     "Debuff": "30% Slow",
     "Slow Duration": "0.6 seconds",
     "Deactivation time": "1.5 seconds"
    }
   },
   "e": {
    "en": "Cove",
    "cn": "海盾",
    "desc": "【进入】深海视界。【再次激活】即可释放烟雾。按住【射击】/【辅助射击】可调整距离。按【换弹】可切换视野。释放后，【再次激活】即可将烟雾转化为可被摧毁的护盾。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.6 seconds",
     "Max deploy distance": "80 meters",
     "Smoke unequip time": "0.7 seconds",
     "Orb velocity": "64 meters per second",
     "Deploy time": "1 second",
     "Radius": "4.6 meters",
     "Duration": "19.25 seconds",
     "Shield windup": "0.8 seconds",
     "Shield unequip time": "0.5 seconds",
     "Shield deactivation time": "1 second",
     "Smoke deactivation time": "1 second"
    }
   },
   "x": {
    "en": "Reckoning",
    "cn": "怒涛",
    "desc": "【装备】怒涛。按【射击】向前推出一道可阻挡视野的水墙，并使所有接触到的玩家视野收缩和减速。【再次激活】即可使水墙提前停止。",
    "creds": null,
    "uses": null,
    "key": "D",
    "stats": {
     "Equip time": "0.8 seconds",
     "Cast time": "0.7 seconds",
     "Unequip time": "0.9 seconds",
     "Chunks": "5",
     "rowspan=2| Length": "5.6 meters per chunk (Including overlap)",
     "Effective distance between Harbor and wave": "8 meters",
     "Velocity": "8 meters/second",
     "Maximum rise": "1.1 meters",
     "Maximum drop": "8 meters",
     "Travel distance": "34 meters",
     "Duration (if stopped)": "7 seconds",
     "Nearsight duration": "3 seconds",
     "Slow duration": "2 seconds",
     "title=Pre-v11.10 Reckoning": "iconimage=Reckoning v1"
    }
   }
  }
 },
 "vyse": {
  "en": "Vyse",
  "cn": "维斯",
  "slots": {
   "c": {
    "en": "Razorvine",
    "cn": "剃刀藤蔓",
    "desc": "【装备】可被摧毁的剃刀藤蔓。按【射击】将其掷出。剃刀藤蔓会在落地后进入隐形状态。与其【互动】会生成一片区域，对穿行的玩家造成伤害和减速。 此道具可以在【购买阶段】召回。",
    "creds": 150,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.8 seconds",
     "Deploy time": "0.75 seconds",
     "Detection radius": "3.5 meters",
     "Windup": "0.2 seconds",
     "Radius": "6.25 meters",
     "Slow amount": "15%",
     "Damage per distance": "10 per 1.25 meters",
     "Duration": "Total 6 seconds (Includes Windup)"
    }
   },
   "q": {
    "en": "Shear",
    "cn": "裁断",
    "desc": "【装备】裁断。按【射击】进行部署。裁断会在放置后进入隐形状态。敌人经过时触发，短暂延迟后生成一道不可摧毁的墙体。 此道具可以在【购买阶段】召回。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.7 seconds",
     "Max deploy distance": "15 meters",
     "rowspan=3| Wall dimensions": "Min-Max Length: 1-12 meters",
     "Unequip time": "0.8 seconds",
     "Deploy time": "2 seconds",
     "Detection distance": "3.5 meters",
     "Windup": "0.8 seconds",
     "rowspan=3| Duration": "Total 6 seconds",
     "Expiration warning at 3.7 seconds": "*-->",
     "0.8-second deactivation time": "Game files"
    }
   },
   "e": {
    "en": "Arc Rose",
    "cn": "弧光玫瑰",
    "desc": "【装备】可被摧毁的弧光玫瑰。按【射击】进行部署。按【辅助射击】可放置在墙的另一侧。【再次激活】可致盲所有目击它的玩家。 此道具可以被召回。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max targeting distance": "20 meters",
     "Max wall penetration": "10 meters",
     "Max deploy height": "4.5 meters",
     "Unequip time": "0.7 seconds",
     "Detection radius": "10 meters",
     "Deploy time": "0.8 seconds",
     "Max recall distance": "32.5 meters",
     "Windup time": "0.5 seconds",
     "Max blind duration": "2 seconds"
    }
   },
   "x": {
    "en": "Steel Garden",
    "cn": "铁棘禁园",
    "desc": "【装备】铁棘禁园。按【射击】进行部署。短暂延迟后，阻塞范围内敌人的主要武器。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.7 seconds",
     "Radius": "28 meters",
     "Unequip time": "0.8 seconds",
     "Windup": "4.4 seconds",
     "Jammed duration": "8 seconds"
    }
   }
  }
 },
 "viper": {
  "en": "Viper",
  "cn": "蝰蛇",
  "slots": {
   "c": {
    "en": "Snake Bite",
    "cn": "蛇吻",
    "desc": "【装备】蛇吻。按【射击】发射。落地后，生成一片区域，对其中的所有玩家施加易伤效果并造成少量伤害。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Radius": "4.5 meters",
     "rowspan=3| Damage": "1 per tick",
     "Total 76-79; (152-158 with Vulnerable)": "Range's training bot",
     "rowspan=2| Ticks/Tick rate": "12.5 per second; 1 every 0.08 seconds",
     "Total 76-79 ticks": "Range's training bot"
    }
   },
   "q": {
    "en": "Poison Cloud",
    "cn": "瘴云",
    "desc": "【装备】瘴云。按【射击】将其掷出。按【辅助射击】可轻抛。【再次激活】即可消耗燃料，生成一团有毒烟雾，对敌人造成腐坏效果。 此道具可在【购买阶段】回收。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Pickup distance (Buy phase only)": "4 meters",
     "Windup time": "Total 1.75 seconds; 0.75-second windup (fuel consumed after this point);  1 second for smoke to fully form",
     "Radius": "4.5 meters"
    }
   },
   "e": {
    "en": "Toxic Screen",
    "cn": "毒幕",
    "desc": "【装备】毒幕。按【射击】向前沿直线发射并放置气雾发射器阵列。【再次激活】即可消耗燃料，生成一道可阻挡视野的有毒墙体，对敌人造成腐坏效果。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Total Emitters at max range": "30",
     "Wall Dimensions": "2 meters between emitters; 60 meters at max length; 4-meter height",
     "Windup times": "0.5-second windup (fuel consumed after this point)",
     "Deactivation time": "0.8 seconds",
     "Activation cooldowns": "2 seconds (Deactivation)"
    }
   },
   "x": {
    "en": "Viper's Pit",
    "cn": "蝰腹",
    "desc": "【装备】蝰腹。按【射击】生成一大片可阻挡视野的有毒气雾，并使其中的敌人受到腐坏效果。 【按住激活】可使气雾消散。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.5 seconds",
     "Max cast radius for cloud's center": "7.25 meters",
     "Unequip time": "1.35 seconds",
     "Deploy time": "Total 6 seconds; 1-second channel time; 5-second expansion time",
     "Maximum radius": "9 meters",
     "Vision radius": "8.1 meters",
     "Integrity duration": "8 seconds",
     "Integrity regeneration rate": "4% per second",
     "Deactivation time": "Total 3.25 seconds; 1-second holding deactivation command; 0.5-second delay; 1.75-second collapse time"
    }
   }
  }
 },
 "hush": {
  "en": "Hush",
  "cn": "遐思",
  "slots": {
   "c": {
    "en": "Flow",
    "cn": "身随念动",
    "desc": "【立即】创造一个锚点。如果遐思位于空中，将短暂在原地悬浮。短暂延迟后，飞向锚点。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Windup time": "0.75 seconds",
     "Anchor deployment distance": "17 meters; (Can be reduced if pushed back by terrain)",
     "Velocity": "22.5 meters per second",
     "Maximum dash height": "10 meters",
     "Unequip time": "0.3 seconds"
    }
   },
   "q": {
    "en": "Flashbulb",
    "cn": "灵光一念",
    "desc": "【装备】灵光一念。按【射击】将其掷出。按【辅助射击】进行准备。【再次激活】使其朝你的准星位置移动。此道具会在接触到任何表面后或在一段延迟后爆炸，致盲所有目击它的玩家。",
    "creds": 250,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip times": "0.45 seconds (Primary/Alt fire); 0.5 seconds (Primary/Alt fire reactivations)",
     "Max grenade durations": "3 seconds (Primary fire); 8 seconds (Alt fire)",
     "Windup": "0.5 seconds",
     "Max blind duration": "1.5 seconds"
    }
   },
   "e": {
    "en": "Displacement",
    "cn": "念落星移",
    "desc": "【装备】念落星移。按【射击】将其掷出。按【辅助射击】进行准备。【再次激活】使其朝你的准星位置移动。此道具会在接触到任何表面后或在一段延迟后爆炸，将其中的玩家拉向其中心；若玩家与任意表面或其他玩家相撞，还会受到震荡。 每击败两名敌人，可重置充能。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip times": "0.45 seconds (Primary/Alt fire); 0.5 seconds (Primary/Alt fire reactivations)",
     "Max dice durations": "3 seconds (Primary fire); 8 seconds (Alt fire)",
     "Windup": "0.8 seconds",
     "Concuss duration": "1.4 seconds"
    }
   },
   "x": {
    "en": "Suspension",
    "cn": "万念皆空",
    "desc": "【立即】准备万念皆空。按【射击】将其放出，期间可使用准星进行引导。【再次激活】或再次按【射击】引爆，使所有玩家悬浮。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1 second",
     "Reequip time": "0.4 seconds",
     "Max duration": "6 seconds",
     "Maximum travel time in air": "2 seconds",
     "Radius": "7 meters",
     "Unequip times": "0.5 seconds (Reactivation); 0.25 seconds (Duration timeout)",
     "Levitate duration": "4 seconds"
    }
   }
  }
 },
 "phoenix": {
  "en": "Phoenix",
  "cn": "不死鸟",
  "slots": {
   "c": {
    "en": "Blaze",
    "cn": "火冒三丈",
    "desc": "【装备】火冒三丈。按【射击】向前发射一道可阻挡视野的火焰墙，对穿过它的所有玩家造成伤害。【按住射击】可使其朝你准星的方向移动。",
    "creds": 150,
    "uses": 1,
    "key": "D",
    "stats": {
     "Equip time": "0.8 seconds",
     "Deploy time": "0.125-0.75 seconds; (Depending on distance)",
     "Unequip time": "0.5 seconds",
     "Length": "1–21 meters",
     "Damage": "1 per tick; Total 225-240",
     "x0.5 multiplier to objects": "Game files ()",
     "Ticks/Tick Rate": "30 per second; (1 every 0.033 seconds); Total 225-240 ticks",
     "Duration": "8 seconds"
    }
   },
   "q": {
    "en": "Hot Hands",
    "cn": "火热手感",
    "desc": "【装备】火热手感。按【射击】将其掷出。按【辅助射击】可轻抛。落地后，生成一片火焰区域，对其中的所有玩家造成伤害。",
    "creds": 200,
    "uses": 1,
    "key": "D",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Maximum air time": "1.5 seconds",
     "Radius": "4.5 meters",
     "Damage": "1 per tick; Total 195-240; x0.5 multiplier to objects",
     "Ticks/Tick Rate": "60 per second; (1 every 0.0167 seconds); Total 195-240 ticks",
     "Duration": "4 seconds"
    }
   },
   "e": {
    "en": "Curveball",
    "cn": "闪光曲球",
    "desc": "【装备】闪光曲球。按【射击】投掷左曲球，按【辅助射击】投掷右曲球。短暂延迟后引爆，致盲所有目击它的玩家。 每击败两名敌人，可重置充能。",
    "creds": 250,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.48 seconds",
     "Windup time": "0.6 seconds",
     "Max blind duration": "1.5 seconds"
    }
   },
   "x": {
    "en": "Run it Back",
    "cn": "再火一回",
    "desc": "【立即】在当前位置放置标记。在受到致命伤害或再火一回结束时，返回标记位置满血重生，且保留技能激活时的护甲值。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Duration": "10 seconds; (Includes 1-second activation animation)",
     "Revive duration": "Total 2.4 seconds; 1-second dissipate; 1.4-second respawn"
    }
   }
  }
 },
 "veto": {
  "en": "Veto",
  "cn": "禁灭",
  "slots": {
   "c": {
    "en": "Crosscut",
    "cn": "涡流折跃",
    "desc": "【装备】可被摧毁的涡流折跃。按【射击】进行部署。处于范围内时，与其【互动】可传送到其位置。 此道具可以在【购买阶段】召回。",
    "creds": 200,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max cast distance": "20 meters",
     "Unequip time": "0.5 seconds",
     "Deployment time": "0.75 seconds",
     "Vortex radius": "30 meters",
     "rowspan=2| Teleport duration": "Total duration: 1.6 seconds"
    }
   },
   "q": {
    "en": "Chokehold",
    "cn": "裂变残片",
    "desc": "【装备】可被摧毁的裂变残片。按【射击】将其掷出。裂变残片会在落地后进入隐形状态。附近范围内出现可见的敌人时触发，捆缚敌人，并对其施加致聋和腐坏效果。 此道具可以在【购买阶段】召回。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.6 seconds"
    }
   },
   "e": {
    "en": "Interceptor",
    "cn": "噬源体",
    "desc": "【装备】可被摧毁的噬源体。按【射击】进行部署。【再次激活】即可激活。激活后，摧毁一切可以被射击或能从玩家身上弹开的敌方装置，仅对技能范围及其视线范围内的装置生效。 此道具可以被召回。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Deployment distance": "7 meters; (Can be reduced if pushed back by terrain)",
     "Unequip time": "0.7 seconds",
     "Deployment time": "0.35 seconds to travel to target location at max deployment distance",
     "Windup time": "0.5 seconds",
     "Cast time": "0.5 seconds",
     "Duration": "9 seconds",
     "Radius": "18 meters",
     "Damage": "100 per tick",
     "Ticks/Tick rate": "8 per second; (1 every 0.125 secs)",
     "Targeting delay": "0.2 seconds"
    }
   },
   "x": {
    "en": "Evolution",
    "cn": "完全进化",
    "desc": "【立即】进入进化状态。 进化状态会提供作战强化、持续治疗，并使你免疫除武器外的减益效果和伤害。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Windup time": "1 second",
     "Buffs": "+10% Equip speed; +10% Fire rate; +10% Reload speed; +10% Recovery speed",
     "Healing": "40 HP/sec"
    }
   }
  }
 },
 "astra": {
  "en": "Astra",
  "cn": "星礈",
  "slots": {
   "c": {
    "en": "Gravity Well",
    "cn": "重力之阱",
    "desc": "【激活】一颗星体，生成一片区域，处于该区域的所有玩家会被拉向中心点，随后爆炸并对陷入其中的所有玩家施加易伤效果。",
    "creds": null,
    "uses": 1,
    "key": "C",
    "stats": {
     "Windup time": "1.25 seconds",
     "Radius": "4.75 meters",
     "Pull duration": "2 seconds",
     "Vulnerable duration": "2.5 seconds"
    }
   },
   "q": {
    "en": "Nova Pulse",
    "cn": "新星脉冲",
    "desc": "【激活】一颗星体，将其引爆，对所有被命中的玩家造成震荡效果。",
    "creds": null,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Radius": "4.75 meters"
    }
   },
   "e": {
    "en": "Nebula",
    "cn": "星云",
    "desc": "【激活】一颗星体，将其转化为烟雾。",
    "creds": null,
    "uses": null,
    "key": null,
    "stats": {}
   },
   "x": {
    "en": "Cosmic Divide",
    "cn": "宇宙分裂",
    "desc": "【进入】星界形态。按【辅助射击】以【装备】宇宙分裂。按【射击】设置起点，调整方向后再次按【射击】，即可生成一道无法被摧毁且能阻隔声音的墙体。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Unequip time": "0.4 seconds",
     "Windup time": "2.667 seconds",
     "Duration": "21-second total effective duration; 2.5-second deformation time"
    }
   }
  }
 },
 "brimstone": {
  "en": "Brimstone",
  "cn": "炼狱",
  "slots": {
   "c": {
    "en": "Stim Beacon",
    "cn": "振奋信标",
    "desc": "【立即】投掷一个振奋信标。落地后，生成一片区域，为其中的队友提供作战强化和加速效果。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Unequip time": "0.7 seconds",
     "Radius": "6 meters",
     "Buffs": "+10% Equip speed; +10% Fire rate; +10% Reload speed; +10% Recovery speed; +10% Speed Boost",
     "Buff duration": "4 seconds",
     "Beacon duration": "12 seconds"
    }
   },
   "q": {
    "en": "Incendiary",
    "cn": "燃烧榴弹",
    "desc": "【装备】燃烧榴弹。按【射击】发射。落地后，生成一片区域，对其中的所有玩家造成伤害。",
    "creds": 250,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "1.1 seconds",
     "Unequip time": "0.7 seconds",
     "Radius": "4.5 meters",
     "Damage": "1 per tick"
    }
   },
   "e": {
    "en": "Sky Smoke",
    "cn": "空投烟幕",
    "desc": "【装备】战术地图。按【射击】设定烟雾位置。按【辅助射击】施放烟雾。",
    "creds": 100,
    "uses": 3,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max cast range": "55 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1 seconds",
     "Radius": "4.15 meters",
     "rowspan=2| Duration": "19.25 seconds"
    }
   },
   "x": {
    "en": "Orbital Strike",
    "cn": "天基光束",
    "desc": "【装备】战术地图。按【射击】向目标位置释放天基光束，持续对所有玩家造成大量伤害。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.74 seconds",
     "Max cast range": "60 meters",
     "Unequip time": "1 second",
     "Windup time": "2 seconds",
     "Radius": "9 meters",
     "Damage": "20 per tick; Total 400-500",
     "Ticks/Tick rate": "6.67 per second; (1 every 0.15 seconds); Total 20-25 ticks",
     "Duration": "3 seconds at full size; 0.75-second fadeaway time"
    }
   }
  }
 },
 "iso": {
  "en": "Iso",
  "cn": "壹决",
  "slots": {
   "c": {
    "en": "Contingency",
    "cn": "绝对屏障",
    "desc": "【装备】绝对屏障。按【射击】向前推出一道不可被摧毁、可阻挡视野的墙体。按【辅助射击】可推出速度更慢的墙体。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.5 seconds",
     "Travel distance": "27.5 meters (primary cast); 13.75 meters (alt cast)",
     "Distance between Iso and wall on cast": "5 meters",
     "Time taken to fully form": "0.4 seconds",
     "Duration": "5.4 seconds total; 4.6 seconds at full size",
     "Deactivation time": "0.4 seconds"
    }
   },
   "q": {
    "en": "Undercut",
    "cn": "稳态剥离",
    "desc": "【装备】稳态剥离。按【射击】将其放出。对范围内的所有玩家施加压制和易伤效果。",
    "creds": 300,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.5 seconds",
     "Velocity": "22.5 meters/second",
     "Duration": "1.55 seconds",
     "Travel distance": "34.875 meters"
    }
   },
   "e": {
    "en": "Double Tap",
    "cn": "战斗心流",
    "desc": "【立即】集中意念，进入心流状态。获得一道可抵挡一次伤害的护盾。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Windup": "1 seconds",
     "Shield width": "1 meter"
    }
   },
   "x": {
    "en": "Kill Contract",
    "cn": "决斗通牒",
    "desc": "【装备】决斗通牒。按【射击】向前释放一片区域，将你和命中的首名敌人拉入一场一对一的决斗。 在决斗开始时集中意念，进入心流状态。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "1.1 seconds",
     "Column area": "36-meter length; 15-meter width",
     "Unequip time": "0.8 seconds",
     "Capture windup": "0.9 seconds",
     "Transportation duration to and from arena": "0.5 seconds",
     "Arena creation duration": "1.5 seconds",
     "Max duel duration": "13 seconds",
     "Initial distance between agents on Arena spawn": "21 meters",
     "Contingency duration": "2.5 seconds",
     "Time until exit on kill": "2 seconds"
    }
   }
  }
 },
 "clove": {
  "en": "Clove",
  "cn": "暮蝶",
  "slots": {
   "c": {
    "en": "Pick-me-up",
    "cn": "虹吸",
    "desc": "瞄准一名被你造成伤害或击败的阵亡敌人【激活】，即可获得加速和过量治疗。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Max duration allowed for damaging assist to enable ability activation": "Within 6 seconds",
     "Activation window upon eligible takedown": "4.5 seconds",
     "Activation duration": "0.7 seconds",
     "Bonus movement speed": "+10%",
     "Buff duration": "10 seconds (Overheal); 3 seconds (Movement Speed)",
     "Overhealing rates": "Healing: 50 HP/s; Decay: 25 HP/s",
     "Maximum Overheal": "50 HP"
    }
   },
   "q": {
    "en": "Meddle",
    "cn": "整蛊",
    "desc": "【装备】整蛊。按【射击】将其掷出。落地时爆炸，对范围内的所有玩家造成腐坏效果。",
    "creds": 250,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Windup": "0.75 seconds after in contact with ground",
     "Radius": "4 meters",
     "Decay rates": "Decay: 90 HP over 0.75 seconds (120 HP/s); Restoration: 90 HP over 1.75 seconds (51 HP/s)",
     "Maximum decayed health": "90 HP",
     "Decay duration": "5 seconds (Includes decaying and restoration times)"
    }
   },
   "e": {
    "en": "Ruse",
    "cn": "霞染",
    "desc": "【装备】战术地图。按【射击】设定烟雾位置。按【辅助射击】施放烟雾。 阵亡期间，暮蝶可使用霞染施放短暂存在的烟雾。",
    "creds": 150,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.6 seconds",
     "Max cast range": "60 meters (Alive); 42.5 meters (Dead)",
     "Unequip time": "0.7 seconds",
     "Windup time": "1 second",
     "Radius": "4 meters",
     "rowspan=2| Duration": "Alive: 14 seconds (includes 0.5-second formation time and 0.5-second expiration time); Expiration warning at 12 seconds"
    }
   },
   "x": {
    "en": "Not Dead Yet",
    "cn": "化蝶",
    "desc": "被击败后，【激活】此技能即可引导自我复活。引导期间，暮蝶处于无形状态。【再次激活】即可提前结束引导。复活后，必须完成一次击败或助攻才能继续存活。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Revive duration": "1.5 seconds",
     "Maximum intangibility duration": "2 seconds",
     "Deactivation duration": "0.8 seconds",
     "Resurrection timer": "10 seconds"
    }
   }
  }
 },
 "neon": {
  "en": "Neon",
  "cn": "霓虹",
  "slots": {
   "c": {
    "en": "Fast Lane",
    "cn": "高速通道",
    "desc": "【立即】释放两道可阻挡视野的墙体。墙体会向前延伸，直至碰到物体表面为止。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Unequip time": "1 second",
     "Deploy time": "0.4 seconds",
     "Length": "46.5 m total; 45 meters in front of Neon; 1.5 m behind Neon",
     "Distance between walls": "3.5 meters",
     "Duration": "4 seconds",
     "rowspan=2| Wall Dissolve Duration": "2 seconds",
     "(Includes 1-second telegraph time during walls' active duration)": "Game files"
    }
   },
   "q": {
    "en": "Relay Bolt",
    "cn": "闪电弹球",
    "desc": "【立即】投掷一支能量弹，可弹跳一次。每次触碰到物体表面都会爆炸，震荡范围内的所有玩家。",
    "creds": 200,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Unequip time": "0.7 seconds",
     "Max projectile duration": "5 seconds",
     "Radius": "5 meters",
     "Explosion windup time": "1 second",
     "Concuss duration": "2.5 seconds"
    }
   },
   "e": {
    "en": "High Gear",
    "cn": "充能疾驰",
    "desc": "【立即】消耗燃料，获得加速。【再次激活】可取消。按【辅助射击】向前方或当前移动方向滑行。 每击败两名敌人，可重置滑行。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Activation animation duration": "0.7 seconds",
     "Movement speed increase": "+35% (9.11 m/s)",
     "Slide duration": "0.6 seconds",
     "Slide distance": "7 meters"
    }
   },
   "x": {
    "en": "Overdrive",
    "cn": "超限暴走",
    "desc": "【立即】刷新充能疾驰。获得发射精准闪电光束的能力，可在充能疾驰激活期间使用。 按【射击】开火。击败敌人时，完全恢复燃料。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Initial windup time": "1 second",
     "Ammunition": "40 per \"magazine\"; Minimum 10 ammo required to fire beam; Infinite reserve",
     "Reequip time": "0.333 seconds",
     "Damage": "0-20 meters: 18; 20-42 meters: 18-10; 43+ meters: 10",
     "Damage multipliers": "Headshot: x3Leg shot: x0.85",
     "Fire rate": "20 per second; 1 every 0.05 seconds",
     "Movement penalties": "Airborne: +7° spread",
     "Reload time": "0.5 second delay then 1 ammo every 0.05 seconds"
    }
   }
  }
 },
 "yoru": {
  "en": "Yoru",
  "cn": "夜露",
  "slots": {
   "c": {
    "en": "FAKEOUT",
    "cn": "出其不意",
    "desc": "【装备】出其不意。按【射击】向前派出一个可被摧毁的镜像。按【辅助射击】在当前位置放置标记。与标记【互动】可将其转化为镜像。 镜像会持续前进，并转向首名攻击它的敌人，致盲所有目击它的玩家。",
    "creds": 200,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.7 seconds",
     "Maximum image duration": "10 seconds",
     "Flash angle": "30°; (either side of the direction the image is looking in)",
     "Flash windup time": "0.6 seconds",
     "Max flash duration": "2 seconds"
    }
   },
   "q": {
    "en": "BLINDSIDE",
    "cn": "攻其不备",
    "desc": "【装备】攻其不备。按【射击】将其掷出。在物体表面反弹后爆炸，致盲所有目击它的玩家。",
    "creds": 250,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Unequip time": "0.5 seconds",
     "Max travel time in air": "2 seconds",
     "Windup time": "0.6 seconds",
     "Max flash duration": "1.5 seconds"
    }
   },
   "e": {
    "en": "GATECRASH",
    "cn": "不请自来",
    "desc": "【装备】不请自来。按【射击】将其放出。按【辅助射击】放置。【再次激活】即可传送到其位置。与其【互动】即可触发佯装传送。 每击败两名敌人，可重置充能。",
    "creds": 150,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max deploy length": "3 meters",
     "Unequip time": "0.5 seconds",
     "Tether Duration": "20 seconds",
     "Detection radius": "4 meters",
     "Tether audio cue radius": "12.5 meters",
     "Teleport duration": "Total 1.2 seconds; 0.5-second windup; 0.7-second arrival at tether location",
     "Teleport audio cue radius": "42.5 meters",
     "Fake decal duration": "30 seconds"
    }
   },
   "x": {
    "en": "DIMENSIONAL DRIFT",
    "cn": "神鬼不觉",
    "desc": "【装备】神鬼不觉。按【射击】进入无形和隐形状态。处于此状态时，可以使用不请自来。【再次激活】可提前退出。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.8 seconds",
     "Cast delay": "0.4 seconds",
     "Duration": "10 seconds",
     "Detection radius": "15 meters; (footstep audio only)",
     "Unequip/Return time": "0.8 seconds"
    }
   }
  }
 },
 "waylay": {
  "en": "Waylay",
  "cn": "幻棱",
  "slots": {
   "c": {
    "en": "Saturate",
    "cn": "光棱闪爆",
    "desc": "【装备】光棱闪爆。按【射击】将其掷出。落地时爆炸，干扰范围内的所有玩家。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "? seconds",
     "Unequip time": "0.3 seconds",
     "Maximum air time": "1 second",
     "Windup": "0.6 seconds",
     "Radius": "6 meters",
     "Hinder duration": "3 seconds"
    }
   },
   "q": {
    "en": "Lightspeed",
    "cn": "光速飞跃",
    "desc": "【装备】光速飞跃。按【射击】向前冲刺两次。按【辅助射击】向前冲刺一次。 只有第一次冲刺可以升空。",
    "creds": 300,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "0.8 seconds",
     "Dash duration": "0.45 seconds per dash",
     "Dash distance": "9 meters",
     "Unequip time": "0 seconds"
    }
   },
   "e": {
    "en": "Refract",
    "cn": "溯流回光",
    "desc": "【立即】在当前位置放置标记。【再次激活】即可传送到其位置。穿行时，幻棱处于免疫状态，但无法看到敌人。 每击败两名敌人，可重置充能。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Activation windup": "1 second",
     "Empowered duration": "8 seconds",
     "Reactivation windup": "0.05 seconds",
     "Travel duration": "0.35-2 seconds based on travel distance; Minimum travel duration at travel distances 50 meters",
     "Max vision radius while nearsighted": "35 meters",
     "Unequip time": "0.8 seconds",
     "Self-blind duration on arrival": "0.2 seconds"
    }
   },
   "x": {
    "en": "Convergent Paths",
    "cn": "时光修罗场",
    "desc": "【装备】时光修罗场。按【射击】获得加速，并向前释放一片区域，干扰范围内的所有玩家。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.7 seconds",
     "Area size": "36 x 13.5 meters",
     "Distance between Waylay and AoE": "3 meters",
     "Channel time": "0.6 seconds",
     "Unequip time": "0.5 seconds",
     "Windup": "1 seconds",
     "rowspan=2| Ticks/Tick rate": "1 every 0.125 seconds",
     "Total 4 ticks": "Game files",
     "Buffs": "+10% speed boost",
     "Buff duration": "7 seconds",
     "Debuff duration": "6 seconds"
    }
   }
  }
 },
 "sage": {
  "en": "Sage",
  "cn": "贤者",
  "slots": {
   "c": {
    "en": "Barrier Orb",
    "cn": "玉城",
    "desc": "【装备】可被摧毁的玉城。在此期间，可【再次激活】调转墙体方向或【按住辅助射击】进行旋转。按【射击】放置一道可被摧毁的墙体，墙体将在短暂延迟后加固。",
    "creds": 300,
    "uses": 1,
    "key": "C",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max cast length": "15 meters",
     "Unequip time": "0.7 seconds",
     "Deploy time": "1.35 seconds",
     "Time taken to fortify": "2 seconds (Begins upon casting)",
     "Size": "4 segments; 2.6 x 1.5 meters per segment; Total 10.4 x 1.5 meters",
     "Duration": "Total 40 seconds (Includes deploy time); Begins to decay after 35 seconds"
    }
   },
   "q": {
    "en": "Slow Orb",
    "cn": "薄冰",
    "desc": "【装备】薄冰。按【射击】将其掷出。落地后，生成一片使所有玩家减速的区域，并在敌人穿过时发出提示音。",
    "creds": 200,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Equip time": "0.5 seconds",
     "Unequip time": "0.4 seconds",
     "Windup time": "0.5 seconds",
     "Slow amount": "50%",
     "Duration": "7 seconds"
    }
   },
   "e": {
    "en": "Healing Orb",
    "cn": "逢春",
    "desc": "【装备】逢春。瞄准一名受伤的队友并按【射击】，对其进行治疗。按【辅助射击】对自己施放。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Equip time": "0.5 seconds",
     "Unequip time": "0.7 seconds",
     "Healing": "20 HP/sec, total 100 HP",
     "Duration": "5 seconds"
    }
   },
   "x": {
    "en": "Resurrection",
    "cn": "再起",
    "desc": "【装备】再起。瞄准一名倒下的队友按下【射击】，即可使其复活。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.8 seconds",
     "Max cast distance": "12 meters",
     "Windup time": "2 seconds",
     "Unequip time": "1 second",
     "Revive duration": "1.3 seconds"
    }
   }
  }
 },
 "reyna": {
  "en": "Reyna",
  "cn": "芮娜",
  "slots": {
   "c": {
    "en": "Leer",
    "cn": "睥睨",
    "desc": "【装备】可被摧毁的睥睨。按【射击】放出。短暂延迟后成形，使目击它的敌人受到视野收缩。",
    "creds": 250,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.77 seconds",
     "Deployment distance": "10 meters; (Can be reduced if pushed back by terrain)",
     "Unequip time": "0.5 seconds",
     "Windup time": "0.55 seconds to travel to target location at max deployment distance",
     "Duration while applying nearsight": "1.6 seconds"
    }
   },
   "q": {
    "en": "Devour",
    "cn": "噬尽",
    "desc": "【立即】吞噬一颗魂珠来获得治疗。溢出的治疗量会转化为过量治疗。 【终极技能】激活期间，噬尽会自动施放。",
    "creds": 200,
    "uses": 2,
    "key": "Q",
    "stats": {
     "Activation delay (without Empress)": "0.1 seconds",
     "Unequip time": "0.5 seconds",
     "Healing": "1 per tick; Total 50",
     "rowspan=2| Ticks/Tick rate": "Standard; 16.7 per second; (1 every 0.06 seconds); Total 50 ticks"
    }
   },
   "e": {
    "en": "Dismiss",
    "cn": "逐散",
    "desc": "【立即】吞噬一颗魂珠，短暂进入无形状态。【再次激活】可提前取消。 【终极技能】激活期间，还会进入隐形状态。",
    "creds": 200,
    "uses": 2,
    "key": "E",
    "stats": {
     "Duration": "1.5 seconds",
     "Unequip time": "0.6 seconds",
     "Movement speed increase": "12 m/s"
    }
   },
   "x": {
    "en": "Empress",
    "cn": "女皇旨令",
    "desc": "【立即】进入女皇旨令状态。 女皇旨令会为你提供作战强化，允许无限次吞噬魂珠，并给予永久过量治疗。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Windup time": "1 second",
     "Buffs": "+10% Equip speed; +10% Fire rate; +10% Reload speed; +10% Recovery speed"
    }
   }
  }
 },
 "omen": {
  "en": "Omen",
  "cn": "幽影",
  "slots": {
   "c": {
    "en": "Shrouded Step",
    "cn": "践影",
    "desc": "【装备】践影。按【射击】短暂引导后，传送到目标位置。",
    "creds": 100,
    "uses": 2,
    "key": "C",
    "stats": {
     "Equip time": "0.5 seconds",
     "Max cast distance": "15 meters",
     "Unequip time": "0.7 seconds",
     "Teleport duration": "Total duration: 1.2 seconds",
     "Arrival audio cue radius": "12.5 meters"
    }
   },
   "q": {
    "en": "Paranoia",
    "cn": "暗魇",
    "desc": "【装备】暗魇。按【射击】将其放出。对触碰到的所有玩家施加视野收缩和致聋效果。",
    "creds": 250,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Equip time": "1.1 seconds",
     "Unequip time": "0.7 seconds",
     "Area size": "25 meter travel length",
     "4.3 meter radius": "Game files",
     "Orb velocity": "20 meters per second",
     "Nearsight duration": "2 seconds",
     "Nearsighted vision radius": "7.5 meters"
    }
   },
   "e": {
    "en": "Dark Cover",
    "cn": "黑瘴",
    "desc": "【进入】暗影视界。【再次激活】即可释放烟雾。按住【射击】/【辅助射击】可调整距离。按【换弹】可切换视野。",
    "creds": 150,
    "uses": 2,
    "key": "E",
    "stats": {
     "Equip time": "0.6 seconds",
     "Max deploy distance": "80 meters",
     "Unequip time": "0.7 seconds",
     "Orb velocity": "64 meters per second",
     "Deploy time": "1 second",
     "Radius": "4.1 meters",
     "rowspan=2| Duration": "15 seconds"
    }
   },
   "x": {
    "en": "From the Shadows",
    "cn": "离魂",
    "desc": "【装备】战术地图。按【射击】开始传送到目标位置。传送期间，幽影会以一个可被摧毁的阴影形态出现在目标位置。【再次激活】可取消。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Equip time": "0.5 seconds",
     "Teleport duration": "Total duration: 4 seconds; 1.5-second windup; 2.5-second arrival at target location",
     "Audio cue radius": "22.5 meters"
    }
   }
  }
 },
 "jett": {
  "en": "Jett",
  "cn": "捷风",
  "slots": {
   "c": {
    "en": "Cloudburst",
    "cn": "瞬云",
    "desc": "【立即】投掷一团烟雾。触碰到任意表面或在一段延迟后，形成一朵短暂存在的云雾。【按住激活】可使其朝你准星的方向移动。",
    "creds": 200,
    "uses": 2,
    "key": "C",
    "stats": {
     "Unequip time": "0.25 seconds",
     "Maximum travel time in air": "2 seconds",
     "Radius": "3.35 meters",
     "Duration": "2.5 seconds; (includes 0.6-second deployment time)"
    }
   },
   "q": {
    "en": "Updraft",
    "cn": "凌空",
    "desc": "【立即】腾空直上，高高跃起。",
    "creds": 150,
    "uses": 1,
    "key": "Q",
    "stats": {
     "Duration": "0.6 seconds",
     "Dash distance": "5 meters"
    }
   },
   "e": {
    "en": "Tailwind",
    "cn": "逐风",
    "desc": "【立即】准备一次冲刺。【再次激活】即可向前方或当前移动方向冲刺。 每击败两名敌人，可重置充能。",
    "creds": null,
    "uses": 1,
    "key": "E",
    "stats": {
     "Windup": "1 second",
     "Empowered Duration": "7.5 seconds",
     "Dash Duration": "0.45 seconds",
     "Base dash distance": "11 meters",
     "Unequip time": "0.2 seconds"
    }
   },
   "x": {
    "en": "Blade Storm",
    "cn": "飓刃",
    "desc": "【立即】获得五把高度精准的飞刀，命中头部可造成致命伤害。 按【射击】开火。击败敌人时，刷新飞刀。按【辅助射击】可投掷所有剩余的飞刀，但不会触发飞刀刷新的效果。",
    "creds": null,
    "uses": null,
    "key": "X",
    "stats": {
     "Initial windup time": "1.02 seconds",
     "Ammunition": "5 blades",
     "Reequip time": "0.5 seconds",
     "Quick equip time": "0.15 seconds",
     "Damage": "50",
     "Damage multipliers": "Headshot: x3Leg shot: x0.85",
     "'Single Fire' fire rate": "6 per second; 1 every 0.167 seconds",
     "Unequip times; (out of ammo)": "0.167 seconds (Single fire); 0.45 seconds (Burst fire)"
    }
   }
  }
 }
};
export function officialSkill(agentId, slot) { return OFFICIAL_SKILLS[agentId]?.slots?.[slot] || null; }
