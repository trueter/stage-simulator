import { compass, mount } from '@stage/viewer';
import event from './event.ts';
import { dune } from './extras/dune.ts';
import { moop } from './extras/moop.ts';
import { look } from './stages/why-not/look.ts';

mount(event, { looks: { 'why-not': look }, extras: [compass, dune, moop] });
