// Сгенерировано tools/tscn2js.py из autoload/audio.tscn — не править руками.
import { V, C, R, X, S, NP } from '../gd/scene_data.js';
export default {
  type: "scene", path: "res://autoload/audio.tscn",
  ext: {"1_audio": ["Script", "res://autoload/audio.gd"], "2_pick": ["AudioStream", "res://assets/sfx/pick.wav"], "3_place": ["AudioStream", "res://assets/sfx/place.wav"], "4_note": ["AudioStream", "res://assets/sfx/note.wav"], "5_rotate": ["AudioStream", "res://assets/sfx/rotate.wav"], "6_miss": ["AudioStream", "res://assets/sfx/miss.wav"], "7_error": ["AudioStream", "res://assets/sfx/error.wav"], "8_line": ["AudioStream", "res://assets/sfx/line.wav"], "9_win": ["AudioStream", "res://assets/sfx/win.wav"], "10_jingle": ["AudioStream", "res://assets/sfx/jingle.wav"], "11_star": ["AudioStream", "res://assets/sfx/star.wav"], "12_click": ["AudioStream", "res://assets/sfx/click.wav"], "13_undo": ["AudioStream", "res://assets/sfx/undo.wav"], "14_hint": ["AudioStream", "res://assets/sfx/hint.wav"], "15_puff": ["AudioStream", "res://assets/sfx/puff.wav"], "16_heartbeat": ["AudioStream", "res://assets/sfx/heartbeat.wav"], "17_music": ["AudioStream", "res://assets/music/bgm_main.ogg"]},
  sub: {
  },
  nodes: [
    ["Audio", "Node", null, null, {"process_mode": 3, "script": X("1_audio")}, [], null],
    ["Pick", "AudioStreamPlayer", ".", null, {"stream": X("2_pick"), "volume_db": -10.5, "bus": "SFX"}, [], null],
    ["Place", "AudioStreamPlayer", ".", null, {"stream": X("3_place"), "volume_db": -6, "bus": "SFX"}, [], null],
    ["Note", "AudioStreamPlayer", ".", null, {"stream": X("4_note"), "volume_db": -13.5, "bus": "SFX"}, [], null],
    ["Rotate", "AudioStreamPlayer", ".", null, {"stream": X("5_rotate"), "volume_db": -12.5, "bus": "SFX"}, [], null],
    ["Miss", "AudioStreamPlayer", ".", null, {"stream": X("6_miss"), "volume_db": -11.5, "bus": "SFX"}, [], null],
    ["Error", "AudioStreamPlayer", ".", null, {"stream": X("7_error"), "volume_db": -14, "bus": "SFX"}, [], null],
    ["Line", "AudioStreamPlayer", ".", null, {"stream": X("8_line"), "volume_db": -6.5, "bus": "SFX"}, [], null],
    ["Win", "AudioStreamPlayer", ".", null, {"stream": X("9_win"), "volume_db": -2.5, "bus": "SFX"}, [], null],
    ["Jingle", "AudioStreamPlayer", ".", null, {"stream": X("10_jingle"), "volume_db": -6, "bus": "SFX"}, [], null],
    ["Star", "AudioStreamPlayer", ".", null, {"stream": X("11_star"), "volume_db": -9.5, "bus": "SFX"}, [], null],
    ["Click", "AudioStreamPlayer", ".", null, {"stream": X("12_click"), "volume_db": -8, "bus": "SFX"}, [], null],
    ["Undo", "AudioStreamPlayer", ".", null, {"stream": X("13_undo"), "volume_db": -11, "bus": "SFX"}, [], null],
    ["Hint", "AudioStreamPlayer", ".", null, {"stream": X("14_hint"), "volume_db": -7, "bus": "SFX"}, [], null],
    ["Puff", "AudioStreamPlayer", ".", null, {"stream": X("15_puff"), "volume_db": -8.5, "bus": "SFX"}, [], null],
    ["Heartbeat", "AudioStreamPlayer", ".", null, {"stream": X("16_heartbeat"), "volume_db": -3.5, "bus": "SFX"}, [], null],
    ["Music", "AudioStreamPlayer", ".", null, {"stream": X("17_music"), "volume_db": -12, "bus": "Music"}, [], null],
  ],
};
