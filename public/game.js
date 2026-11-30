// ===== Settings =====
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CELL = 20;                       // size of one grid square in pixels
const COLS = canvas.width / CELL;      // 20 columns
const ROWS = canvas.height / CELL;     // 20 rows
const SPEED = 120;                     // ms between moves (lower = faster)
const FLIP_PAUSE = 400;                // ms freeze after a flip so the player can react

// ===== Game state =====
let snake;        // array of {x, y}; snake[0] is the head, last item is the tail
let dir;          // current direction {x, y}
let nextDir;      // direction chosen by the player for the next move
let food;         // {x, y}
let score;
let loop;         // the setInterval id
let pausedUntil;  // timestamp; the snake doesn't move until then
let alive = false;

// ===== Start / restart =====
function startGame() {
  snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
  dir = { x: 1, y: 0 };
  nextDir = dir;
  score = 0;
  pausedUntil = 0;
  alive = true;
  food = randomFood();

  $('#score').text(score);
  $('#start-screen, #game-over').hide();

  clearInterval(loop);
  loop = setInterval(tick, SPEED);
  draw();
}

// Pick a random empty square for the food
function randomFood() {
  let spot;
  do {
    spot = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
  } while (snake.some(s => s.x === spot.x && s.y === spot.y));
  return spot;
}

// ===== One step of the game =====
function tick() {
  // Frozen right after a flip
  if (Date.now() < pausedUntil) {
    draw();
    return;
  }

  dir = nextDir;
  const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
  const ate = head.x === food.x && head.y === food.y;

  // Hitting a wall ends the game
  const hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;

  // Hitting your own body ends the game.
  // (If you're not eating, the tail moves out of the way, so it doesn't count.)
  const body = ate ? snake : snake.slice(0, -1);
  const hitSelf = body.some(s => s.x === head.x && s.y === head.y);

  if (hitWall || hitSelf) {
    gameOver();
    return;
  }

  snake.unshift(head);        // add the new head

  if (ate) {
    score++;
    $('#score').text(score);
    flip();                   // THE TWIST
    food = randomFood();
  } else {
    snake.pop();              // remove the tail so the length stays the same
  }

  draw();
}

// ===== THE TWIST: the tail becomes the head =====
function flip() {
  snake.reverse();

  // Move away from the segment behind the new head
  dir = { x: snake[0].x - snake[1].x, y: snake[0].y - snake[1].y };
  nextDir = dir;

  // Short freeze so the player can see where they are and pick a direction
  pausedUntil = Date.now() + FLIP_PAUSE;
}

function gameOver() {
  alive = false;
  clearInterval(loop);
  draw();
  $('#final-score').text(score);
  $('#submit-btn').prop('disabled', false).text('Save score'); // reset from last game
  let savedName = '';
  try { savedName = localStorage.getItem('snakeName') || ''; } catch (e) {}
  $('#player-name').val(savedName);
  $('#game-over').show();
}

// ===== Drawing =====
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Food
  ctx.fillStyle = '#ef4444';
  drawCell(food, 4);

  // Body
  snake.forEach((seg, i) => {
    if (i === 0) ctx.fillStyle = '#4ade80';                 // head: light green
    else if (i === snake.length - 1) ctx.fillStyle = '#f59e0b'; // tail: orange
    else ctx.fillStyle = '#16a34a';                         // body: green
    drawCell(seg, 1);
  });

  // Arrow on the tail showing which way you'll go after the next flip
  const tail = snake[snake.length - 1];
  const beforeTail = snake[snake.length - 2];
  drawArrow(tail, tail.x - beforeTail.x, tail.y - beforeTail.y);

  // "FLIP!" text during the freeze
  if (alive && Date.now() < pausedUntil) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FLIP!', canvas.width / 2, 40);
  }
}

function drawCell(pos, padding) {
  ctx.fillRect(pos.x * CELL + padding, pos.y * CELL + padding, CELL - padding * 2, CELL - padding * 2);
}

// Small triangle pointing in direction (dx, dy) inside a cell
function drawArrow(pos, dx, dy) {
  const cx = pos.x * CELL + CELL / 2;
  const cy = pos.y * CELL + CELL / 2;
  const s = CELL / 3;
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(cx + dx * s, cy + dy * s);               // tip
  ctx.lineTo(cx - dx * s / 2 + dy * s, cy - dy * s / 2 + dx * s);
  ctx.lineTo(cx - dx * s / 2 - dy * s, cy - dy * s / 2 - dx * s);
  ctx.closePath();
  ctx.fill();
}

// ===== Controls =====
const KEYS = {
  ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 },
};

$(document).on('keydown', function (e) {
  if (!alive) return;
  if ($(e.target).is('input')) return;   // don't steer while typing a name
  const d = KEYS[e.key];
  if (!d) return;
  e.preventDefault();                    // stop arrow keys from scrolling the page

  // Don't allow turning straight back into your own neck
  const neck = snake[1];
  if (snake[0].x + d.x === neck.x && snake[0].y + d.y === neck.y) return;

  nextDir = d;
});

$('#start-btn, #restart-btn').on('click', startGame);

// ===== Leaderboard (talks to the backend API) =====

// Ask the server for the top 10 and show them in the list
function loadLeaderboard() {
  $.get('/api/scores')
    .done(function (scores) {
      const $list = $('#leaderboard-list').empty();
      if (scores.length === 0) {
        $list.append($('<li class="muted">').text('No scores yet. Be the first!'));
        return;
      }
      scores.forEach(function (s) {
        // .text() (not .html()) so nobody can inject HTML through their name
        $list.append($('<li>').text(s.name + ' — ' + s.score));
      });
    })
    .fail(function () {
      $('#leaderboard-list').html('<li class="muted">Could not load scores</li>');
    });
}

// Send this game's score to the server
function submitScore() {
  const name = $('#player-name').val().trim();
  if (!name) {
    $('#player-name').focus();
    return;
  }

  $('#submit-btn').prop('disabled', true).text('Saving...'); // stop double-clicks

  $.ajax({
    url: '/api/scores',
    method: 'POST',
    contentType: 'application/json',
    data: JSON.stringify({ name: name, score: score }),
  })
    .done(function () {
      $('#submit-btn').text('Saved!');
      try { localStorage.setItem('snakeName', name); } catch (e) {} // remember for next time
      loadLeaderboard();
    })
    .fail(function () {
      $('#submit-btn').prop('disabled', false).text('Try again');
    });
}

$('#submit-btn').on('click', submitScore);
$('#player-name').on('keydown', function (e) {
  if (e.key === 'Enter') submitScore();
});

// Load the leaderboard as soon as the page opens
loadLeaderboard();
