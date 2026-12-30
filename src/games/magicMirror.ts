import { GestureRecognizer, type Gesture } from '../gestures/recognizer'

export type MagicEvent = { gesture: Gesture; time: number }

export class MagicMirror {
  readonly recognizer = new GestureRecognizer()
  event: MagicEvent | null = null

  trigger(gesture: Gesture, time: number) {
    this.event = { gesture, time }
  }
}
