import { mount } from '@stage/viewer';
import event from './event.ts';
import { forest } from './extras/forest.ts';
import { playDrums } from './extras/play-drums.ts';
import { look } from './stages/prayer-tree/look.ts';

mount(event, { looks: { 'prayer-tree': look }, extras: [forest, playDrums] });
