import type Phaser from 'phaser'

// Cut the two transparent sheets once, keeping a common ground line within each cycle.
export class RoadArt {
  private sprites: Phaser.GameObjects.Image[] = []
  private used = 0

  readonly details: Phaser.GameObjects.Graphics

  constructor(private scene: Phaser.Scene) {
    this.details = scene.add.graphics().setDepth(3)
    const wagon = scene.textures.get('wagon')
    const scout = scene.textures.get('scout')
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 209
      const row = Math.floor(i / 2)
      scout.add(i, 0, x, row * 209, 209, 204)
      wagon.add(i, 0, x, row * 140, 209, 134)
    }
    wagon.add('bed', 0, 5, 306, 199, 89)
    wagon.add('cargo', 0, 220, 296, 190, 101)
  }

  place(
    key: 'wagon' | 'scout',
    frame: string | number,
    x: number,
    y: number,
    width: number,
    height: number,
    dir: number,
  ) {
    const image = (this.sprites[this.used++] ??= this.scene.add
      .image(x, y, key, frame)
      .setOrigin(0.5, 1)
      .setDepth(2))
    if (image.texture.key !== key || image.frame.name !== frame) image.setTexture(key, frame)
    image
      .setPosition(x, y)
      .setDisplaySize(width, height)
      .setFlipX(dir < 0)
      .setVisible(true)
  }

  finish() {
    for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].setVisible(false)
    this.used = 0
  }
}
