'use strict';

let ELECTION_POSITIONS = [];
let state = { candidates: {}, votes: {} };
let chatCollapsed = true;

function showModalMessage(message, isError) {
  const modal = document.getElementById('modal');
  const modalText = document.getElementById('modalText');
  if (!modal || !modalText) return;
  modalText.textContent = message;
  modal.classList.toggle('error', isError);
  modal.style.display = 'block';
}

function toggleChat(event) {
  if (event) event.preventDefault();
  const chatWidget = document.getElementById('chatWidget');
  if (!chatWidget) return;
  chatCollapsed = !chatCollapsed;
  chatWidget.classList.toggle('collapsed', chatCollapsed);
}

function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const chatLog = document.getElementById('chatLog');
  if (!input || !chatLog) return;
  const message = input.value.trim();
  if (!message) return;
  const msgElement = document.createElement('div');
  msgElement.className = 'chat-message';
  msgElement.textContent = message;
  chatLog.appendChild(msgElement);
  input.value = '';
  chatLog.scrollTop = chatLog.scrollHeight;
}

function openCandidacyModal() {
  const voterSession = sessionStorage.getItem('voter_session');
  if (!voterSession) {
    showModalMessage('Please login to submit candidacy', true);
    return;
  }
  const voter = JSON.parse(voterSession);
  const programInput = document.getElementById('candidateProgram');
  if (!programInput) return;
  programInput.value = voter.program || '';
  const modal = document.getElementById('candidacyModal');
  if (modal) modal.style.display = 'block';
}

function closeCandidacyModal() {
  const modal = document.getElementById('candidacyModal');
  if (modal) modal.style.display = 'none';
}

function submitCandidacy() {
  const programInput = document.getElementById('candidateProgram');
  const nameInput = document.getElementById('candidateName');
  const positionInput = document.getElementById('candidatePosition');
  if (!programInput || !nameInput || !positionInput) {
    showModalMessage('Candidacy form elements missing', true);
    return;
  }
  const program = programInput.value.trim();
  const name = nameInput.value.trim();
  const position = positionInput.value.trim();
  if (!name || !position || !program) {
    showModalMessage('All candidacy fields are required', true);
    return;
  }
  dbClient.from('candidates').insert([{ name, position, program, created_at: new Date().toISOString() }]).then(({ error }) => {
    if (error) {
      showModalMessage(`Candidacy submission failed: ${error.message}`, true);
    } else {
      showModalMessage('Candidacy submitted successfully', false);
      closeCandidacyModal();
      loadCandidatesFromDb();
    }
  });
}

async function loadCandidatesFromDb() {
  try {
    const voterSession = sessionStorage.getItem('voter_session');
    if (!voterSession) {
      showModalMessage('Please login to view candidates', true);
      return;
    }

    const voter = JSON.parse(voterSession);
    const voterProgram = voter.program;

    if (!voterProgram) {
      showModalMessage('No program associated with your account', true);
      return;
    }

    console.log('Loading candidates for program:', voterProgram);

    const { data, error } = await dbClient
      .from('candidates')
      .select('*')
      .eq('program', voterProgram);

    if (error) {
      console.error('Failed to load candidates:', error);
      showModalMessage(`Failed to load candidates: ${error.message}`, true);
      return;
    }

    console.log('Candidates loaded:', data);

    if (!data || data.length === 0) {
      const ballotForm = document.getElementById('ballotForm');
      if (ballotForm) {
        ballotForm.innerHTML = `<p style="text-align: center; color: #666; padding: 2rem;">No candidates found for your program (${voterProgram}). Please contact the administrator.</p>`;
      }
      ELECTION_POSITIONS = [];
      state.candidates = [];
      return;
    }

    // Group candidates by position
    const positionMap = {};
    data.forEach(row => {
      const position = row.position || row.role || 'Unknown Position';
      if (!positionMap[position]) {
        positionMap[position] = [];
      }
      positionMap[position].push({
        id: row.id,
        name: row.name,
        platform: row.platform || '',
        position: position
      });
    });

    ELECTION_POSITIONS = Object.keys(positionMap);
    state.candidates = positionMap;

    console.log('Positions loaded:', ELECTION_POSITIONS);
    renderCandidates();

  } catch (err) {
    console.error('loadCandidatesFromDb error:', err);
    showModalMessage('Error loading candidates: ' + err.message, true);
  }
}

function renderCandidates() {
  const ballotForm = document.getElementById('ballotForm');
  if (!ballotForm) return;
  ballotForm.innerHTML = '';
  ELECTION_POSITIONS.forEach(position => {
    const positionSection = document.createElement('div');
    positionSection.className = 'position-section';
    const positionTitle = document.createElement('h3');
    positionTitle.textContent = position;
    positionSection.appendChild(positionTitle);
    const candidates = state.candidates[position] || [];
    if (candidates.length === 0) {
      const noCandidates = document.createElement('p');
      noCandidates.textContent = 'No candidates for this position';
      positionSection.appendChild(noCandidates);
      return;
    }
    candidates.forEach(candidate => {
      const candidateDiv = document.createElement('div');
      candidateDiv.className = 'candidate-option';
      const radioInput = document.createElement('input');
      radioInput.type = 'radio';
      radioInput.name = position;
      radioInput.value = candidate.id;
      radioInput.id = `candidate-${candidate.id}`;
      const candidateLabel = document.createElement('label');
      candidateLabel.htmlFor = `candidate-${candidate.id}`;
      candidateLabel.textContent = candidate.name;
      candidateDiv.appendChild(radioInput);
      candidateDiv.appendChild(candidateLabel);
      positionSection.appendChild(candidateDiv);
    });
    ballotForm.appendChild(positionSection);
  });
}

function castVote() {
  const voterSession = sessionStorage.getItem('voter_session');
  if (!voterSession) {
    showModalMessage('Please login to vote', true);
    return;
  }
  const votes = {};
  let hasVote = false;
  ELECTION_POSITIONS.forEach(position => {
    const selected = document.querySelector(`input[name="${position}"]:checked`);
    if (selected) {
      votes[position] = selected.value;
      hasVote = true;
    }
  });
  if (!hasVote) {
    showModalMessage('Please select at least one candidate', true);
    return;
  }
  state.votes = votes;
  showModalMessage('Vote cast successfully!', false);
  syncVotesToDb();
}

function syncVotesToDb() {
  const voterSession = sessionStorage.getItem('voter_session');
  if (!voterSession) return;
  const voter = JSON.parse(voterSession);
  const voteEntries = Object.entries(state.votes).map(([position, candidateId]) => ({
    voter_id: voter.id,
    position,
    candidate_id: candidateId,
    program: voter.program,
    cast_at: new Date().toISOString()
  }));
  dbClient.from('votes').insert(voteEntries).then(({ error }) => {
    if (error) {
      showModalMessage(`Failed to sync votes: ${error.message}`, true);
    } else {
      showModalMessage('Votes synced to database', false);
    }
  });
}

function updateManilaTime() {
  const apiTime = document.getElementById('apiTime');
  if (!apiTime) return;
  const now = new Date();
  const manilaTime = now.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    hour12: true,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  apiTime.textContent = manilaTime;
}

function fetchWeather() {
  const apiWeather = document.getElementById('apiWeather');
  if (!apiWeather) return;
  fetch('https://api.open-meteo.com/v1/forecast?latitude=10.3157&longitude=123.8854&current=temperature_2m,weathercode&timezone=Asia/Manila')
    .then(response => {
      if (!response.ok) throw new Error('Weather API request failed');
      return response.json();
    })
    .then(data => {
      const temp = data.current.temperature_2m;
      const weatherCode = data.current.weathercode;
      const weatherMap = {
        0: 'Clear', 1: 'Mainly Clear', 2: 'Partly Cloudy', 3: 'Overcast',
        45: 'Fog', 48: 'Depositing Rime Fog',
        51: 'Light Drizzle', 53: 'Moderate Drizzle', 55: 'Dense Drizzle',
        61: 'Light Rain', 63: 'Moderate Rain', 65: 'Heavy Rain',
        71: 'Light Snow', 73: 'Moderate Snow', 75: 'Heavy Snow',
        80: 'Light Rain Showers', 81: 'Moderate Rain Showers', 82: 'Heavy Rain Showers',
        95: 'Thunderstorm', 96: 'Thunderstorm with Light Hail', 99: 'Thunderstorm with Heavy Hail'
      };
      const condition = weatherMap[weatherCode] || 'Unknown';
      apiWeather.textContent = `Cebu: ${temp}°C, ${condition}`;
    })
    .catch(error => {
      apiWeather.textContent = 'Failed to load weather';
      console.error('Weather fetch error:', error);
    });
}

function checkPhilippineHoliday() {
  const apiHoliday = document.getElementById('apiHoliday');
  if (!apiHoliday) return;
  const currentYear = new Date().getFullYear();
  fetch(`https://date.nager.at/api/v3/PublicHolidays/${currentYear}/PH`)
    .then(response => {
      if (!response.ok) throw new Error('Holiday API request failed');
      return response.json();
    })
    .then(holidays => {
      const today = new Date().toISOString().split('T')[0];
      const todayHoliday = holidays.find(holiday => holiday.date === today);
      apiHoliday.textContent = todayHoliday ? `Today: ${todayHoliday.localName}` : 'No Philippine holiday today';
    })
    .catch(error => {
      apiHoliday.textContent = 'Failed to check holidays';
      console.error('Holiday check error:', error);
    });
}

setInterval(updateManilaTime, 1000);
updateManilaTime();
fetchWeather();
checkPhilippineHoliday();
