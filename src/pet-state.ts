import manifest from '../assets/pet/manifest.json';
import idle from '../assets/pet/spritesheets/idle.png';
import interaction from '../assets/pet/spritesheets/interaction.png';
import sleep from '../assets/pet/spritesheets/sleep.png';
import attention from '../assets/pet/spritesheets/attention.png';
import drink from '../assets/pet/spritesheets/drink.png';
import stretch from '../assets/pet/spritesheets/stretch.png';
import eat from '../assets/pet/spritesheets/eat.png';
import computer from '../assets/pet/spritesheets/computer.png';
import think from '../assets/pet/spritesheets/think.png';
import exercise from '../assets/pet/spritesheets/exercise.png';
import gaming_break from '../assets/pet/spritesheets/gaming_break.png';
import posture from '../assets/pet/spritesheets/posture.png';
import eye_rest from '../assets/pet/spritesheets/eye_rest.png';
import personal_care from '../assets/pet/spritesheets/personal_care.png';
import supplement from '../assets/pet/spritesheets/supplement.png';
import cleaning from '../assets/pet/spritesheets/cleaning.png';
import work_study from '../assets/pet/spritesheets/work_study.png';
import breakAnimation from '../assets/pet/spritesheets/break.png';
import hobby from '../assets/pet/spritesheets/hobby.png';
import encourage from '../assets/pet/spritesheets/encourage.png';

export type PetAnimation = 'idle' | 'interaction' | 'sleep' | 'attention' | 'drink' | 'stretch' | 'eat' | 'computer' | 'think' | 'exercise' | 'gaming_break' | 'posture' | 'eye_rest' | 'personal_care' | 'supplement' | 'cleaning' | 'work_study' | 'break' | 'hobby' | 'encourage';

export const animationManifest = manifest;
export const animationSources = { idle, interaction, sleep, attention, drink, stretch, eat, computer, think, exercise, gaming_break, posture, eye_rest, personal_care, supplement, cleaning, work_study, break:breakAnimation, hobby, encourage };
