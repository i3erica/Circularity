//
//  GameScene.swift
//  Circularity
//
//  Created by Brian  on 4/29/18.
//  Copyright © 2018 Brian Abbondanza. All rights reserved.
//  This first iOS application, Dedicated to my Emma.
//  Continuously Edited and Never Released.

import SpriteKit
import GameplayKit

class GameScene: SKScene {

    // MARK: - State

    enum State {
        case ready      // laid out, waiting for the first tap
        case playing    // cursor is orbiting
        case ending     // level won / lost, ignoring taps until the next layout
    }

    // MARK: - Nodes

    var lock = SKShapeNode()
    var path = UIBezierPath()
    var cursor = SKShapeNode()
    var dot = SKShapeNode()

    var gLevelLabel = SKLabelNode()
    var currentScoreLabel = SKLabelNode()
    var bestLabel = SKLabelNode()

    // MARK: - Geometry

    let twoPi = CGFloat.pi * 2
    var radius: CGFloat = 120
    var ringWidth: CGFloat = 40
    var center: CGPoint { return CGPoint(x: frame.width / 2, y: frame.height / 2) }

    // MARK: - Game state

    var state = State.ready
    var cursorAngle: CGFloat = CGFloat.pi / 2     // starts at 12 o'clock
    var direction: CGFloat = -1                   // -1 = clockwise, +1 = counter-clockwise
    var dotAngle: CGFloat = 0
    var dotInReach = false                        // cursor is currently over the dot
    var lastTime: TimeInterval = 0

    var gLevel = 1
    var dots = 0

    let bestLevelKey = "bestLevel"
    var bestLevel: Int {
        get { return UserDefaults.standard.integer(forKey: bestLevelKey) }
        set { UserDefaults.standard.set(newValue, forKey: bestLevelKey) }
    }

    // Colors
    let ringColor = SKColor.cyan
    let accentColor = SKColor.purple
    let winColor = SKColor(red: 46.0/255.0, green: 204.0/255.0, blue: 113.0/255.0, alpha: 1.0)
    let loseColor = SKColor(red: 149.0/255.0, green: 165.0/255.0, blue: 166.0/255.0, alpha: 1.0)

    // MARK: - Setup

    override func didMove(to view: SKView) {
        layoutGame()
    }

    func layoutGame() {
        backgroundColor = SKColor.black

        // Scale the board to the screen so iPhone and iPad both look right.
        radius = min(frame.width, frame.height) * 0.32
        ringWidth = radius / 3.0

        state = .ready
        cursorAngle = CGFloat.pi / 2
        direction = -1
        dotInReach = false

        path = UIBezierPath(arcCenter: center, radius: radius, startAngle: 0, endAngle: twoPi, clockwise: true)
        lock = SKShapeNode(path: path.cgPath)
        lock.strokeColor = ringColor
        lock.lineWidth = ringWidth
        self.addChild(lock)

        cursor = SKShapeNode(rectOf: CGSize(width: ringWidth - 7.0, height: 7.0), cornerRadius: 3.5)
        cursor.fillColor = accentColor
        cursor.zPosition = 2.0
        self.addChild(cursor)
        positionCursor()

        gLevelLabel = SKLabelNode(fontNamed: "AvenirNext")
        gLevelLabel.position = CGPoint(x: center.x, y: center.y + radius + ringWidth + 50)
        gLevelLabel.fontColor = ringColor
        gLevelLabel.text = "Level \(gLevel)"
        self.addChild(gLevelLabel)

        currentScoreLabel = SKLabelNode(fontNamed: "AvenirNext")
        currentScoreLabel.position = center
        currentScoreLabel.fontSize = 44
        currentScoreLabel.verticalAlignmentMode = .center
        currentScoreLabel.fontColor = ringColor
        currentScoreLabel.text = "GO !"
        self.addChild(currentScoreLabel)

        bestLabel = SKLabelNode(fontNamed: "AvenirNext")
        bestLabel.position = CGPoint(x: center.x, y: center.y - radius - ringWidth - 60)
        bestLabel.fontSize = 18
        bestLabel.fontColor = SKColor.darkGray
        bestLabel.text = bestLevel > 0 ? "Best: Level \(bestLevel)" : ""
        self.addChild(bestLabel)

        newDot()
    }

    // MARK: - Difficulty

    /// Cursor speed in radians per second. Level 1 matches the original feel
    /// (300 pt/s on a 120 pt radius = 2.5 rad/s) and ramps up gently to a cap.
    func currentSpeed() -> CGFloat {
        return min(2.5 + 0.12 * CGFloat(gLevel - 1), 4.5)
    }

    /// How far (radians) the cursor may be from the dot's center and still count as a hit.
    func hitWindow() -> CGFloat {
        return (15.0 + 3.5 + 4.0) / radius   // dot radius + half cursor thickness + a little grace
    }

    // MARK: - Touch handling

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        switch state {
        case .ready:
            state = .playing
            updateGLabel()
        case .playing:
            if dotInReach {
                dotWasHit()
            } else {
                gameIsOver()
            }
        case .ending:
            break
        }
    }

    // MARK: - Dot logic

    func dotWasHit() {
        dots += 1
        dotInReach = false
        updateGLabel()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()

        let hitDot = dot
        hitDot.run(SKAction.sequence([
            SKAction.group([
                SKAction.scale(to: 1.8, duration: 0.15),
                SKAction.fadeOut(withDuration: 0.15)
            ]),
            SKAction.removeFromParent()
        ]))

        if dots >= gLevel {
            completed()
            return
        }

        direction = -direction
        newDot()
    }

    func updateGLabel() {
        currentScoreLabel.text = "\(gLevel - dots)"
    }

    func newDot() {
        dot = SKShapeNode(circleOfRadius: 15.0)
        dot.fillColor = accentColor
        dot.strokeColor = ringColor

        // Place the next dot ahead of the cursor in the direction it is about to travel.
        let offset = CGFloat.random(min: 1.0, max: 2.5)
        dotAngle = cursorAngle + direction * offset
        dot.position = point(at: dotAngle)

        self.addChild(dot)
    }

    // MARK: - Win / lose

    func completed() {
        state = .ending
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        cursor.removeFromParent()
        currentScoreLabel.text = "Great Work!!"
        lock.strokeColor = winColor

        // Save progress as soon as a level is cleared, not only on a loss.
        if gLevel > bestLevel {
            bestLevel = gLevel
        }

        let wait = SKAction.wait(forDuration: 0.75)
        run(wait, completion: { [weak self] in
            guard let self = self else { return }
            self.removeAllChildren()
            self.gLevel += 1
            self.dots = 0
            self.layoutGame()
        })
    }

    func gameIsOver() {
        state = .ending
        UINotificationFeedbackGenerator().notificationOccurred(.error)
        cursor.removeFromParent()
        currentScoreLabel.text = "Try Again"
        lock.strokeColor = loseColor

        // Level reached counts as the best once you have actually cleared the one before it.
        let cleared = gLevel - 1
        if cleared > bestLevel {
            bestLevel = cleared
        }

        let wait = SKAction.wait(forDuration: 0.9)
        run(wait, completion: { [weak self] in
            guard let self = self else { return }
            self.removeAllChildren()
            self.dots = 0
            self.layoutGame()
        })
    }

    // MARK: - Frame loop

    override func update(_ currentTime: CFTimeInterval) {
        defer { lastTime = currentTime }
        guard state == .playing, lastTime > 0 else { return }

        // Clamp dt so a hitch (or coming back from the background) can't teleport the cursor.
        let dt = CGFloat(min(currentTime - lastTime, 1.0 / 20.0))
        cursorAngle += direction * currentSpeed() * dt
        // Keep the angle in (-2π, 2π) so it never drifts to huge values.
        if cursorAngle > twoPi { cursorAngle -= twoPi }
        if cursorAngle < -twoPi { cursorAngle += twoPi }
        positionCursor()

        // Hit detection by angle: much more reliable than node intersection at speed.
        if angularDistance(cursorAngle, dotAngle) <= hitWindow() {
            dotInReach = true
        } else if dotInReach {
            // The cursor slid past the dot without a tap.
            gameIsOver()
        }
    }

    // MARK: - Helpers

    func point(at angle: CGFloat) -> CGPoint {
        return CGPoint(x: center.x + radius * cos(angle), y: center.y + radius * sin(angle))
    }

    func positionCursor() {
        cursor.position = point(at: cursorAngle)
        cursor.zRotation = cursorAngle   // long side of the bar stays along the radius
    }

    func angularDistance(_ a: CGFloat, _ b: CGFloat) -> CGFloat {
        var d = abs(a - b).truncatingRemainder(dividingBy: twoPi)
        if d > CGFloat.pi { d = twoPi - d }
        return d
    }
}
