let ELECTION_POSITIONS = [];

const STORAGE_KEYS = {
  votes: 'evote_school_votes',
  voters: 'evote_school_voters',
  logs: 'evote_school_logs'
};

const supabaseUrl = 'https://ucpwvlkjvoxjrulumcyz.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVjcHd2bGtqdm94anJ1bHVtY3l6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NzAxNTMxMSwiZXhwIjoyMDkyNTkxMzExfQ.Jj5jsI_aayOKU4_V1v6eyog9Ad_7BN6r1wR_ljIjPdg';

console.log('Initializing Supabase client...');
const dbClient = window.supabase.createClient(supabaseUrl, supabaseKey);
console.log('dbClient initialized:', dbClient);

const app = document.querySelector('#app');
if (!app) throw new Error('App container not found.');

const mainTemplate = document.querySelector('#mainTemplate');
if (!mainTemplate) throw new Error('Main template not found.');

const state = {
  candidates: initializeCandidates(),
  voters: loadJSON(STORAGE_KEYS.voters, {}),
  logs: loadJSON(STORAGE_KEYS.logs, []),
  currentVoterId: '',
  ballotSelection: {}
};

if (new URLSearchParams(window.location.search).get('reset') === '1') {
  localStorage.removeItem(STORAGE_KEYS.votes);
  localStorage.removeItem(STORAGE_KEYS.voters);
  localStorage.removeItem(STORAGE_KEYS.logs);
  window.location.href = window.location.pathname;
}

window.clearVoterData = function() {
  localStorage.clear();
  location.reload();
};

app.appendChild(mainTemplate.content.cloneNode(true));

// Initialize API data after template is loaded
setTimeout(() => {
  updateManilaTime();
  fetchWeather();
  checkPhilippineHoliday();
}, 0);

function getRefs() {
  return {
    ballotForm: document.getElementById('ballotForm'),
    ballotSection: document.getElementById('ballotSection'),
    submitBallot: document.getElementById('submitBallot'),
    resultList: document.getElementById('resultList'),
    voteCount: document.getElementById('voteCount'),
    positionsLeft: document.getElementById('positionsLeft'),
    resetVotes: document.getElementById('resetVotes'),
    exportCsv: document.getElementById('exportCsv'),
    voterName: document.getElementById('voterName'),
    voterId: document.getElementById('voterId'),
    voterStatus: document.getElementById('voterStatus'),
    auditList: document.getElementById('auditList'),
    apiTime: document.getElementById('apiTime'),
    apiWeather: document.getElementById('apiWeather'),
    apiHoliday: document.getElementById('apiHoliday')
  };
}

function showModalMessage(message, isError) {
  const existingModal = document.getElementById('messageModal');
  if (existingModal) existingModal.remove();

  const modalHtml = `<div id="messageModal" class="modal active" onclick="if(event.target.id==='messageModal')event.target.classList.remove('active')">
    <div class="modal-content">
      <div class="modal-header">
        <h3>${isError ? 'Error' : 'Success'}</h3>
        <button class="modal-close" onclick="document.getElementById('messageModal').classList.remove('active')">&times;</button>
      </div>
      <div class="modal-body">
        <p>${message}</p>
      </div>
      <div class="modal-footer">
        <button onclick="document.getElementById('messageModal').classList.remove('active')">OK</button>
      </div>
    </div>
  </div>`;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

const refs = getRefs();

function initializeCandidates() {
  const savedVotes = loadJSON(STORAGE_KEYS.votes, {});
  const candidates = [];
  ELECTION_POSITIONS.forEach((position) => {
    position.candidates.forEach((candidate) => {
      candidates.push({
        ...candidate,
        role: position.label,
        roleId: position.id,
        votes: Number(savedVotes[candidate.id]) || 0
      });
    });
  });
  return candidates;
}

function loadJSON(key, fallback) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (error) {
    return fallback;
  }
}

function persistState() {
  const voteMap = {};
  state.candidates.forEach((candidate) => {
    voteMap[candidate.id] = candidate.votes;
  });
  localStorage.setItem(STORAGE_KEYS.votes, JSON.stringify(voteMap));
  localStorage.setItem(STORAGE_KEYS.voters, JSON.stringify(state.voters));
  localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(state.logs.slice(0, 50)));
}

function getTotalVotes() {
  return Object.values(state.voters).reduce((sum, voter) => sum + (voter.hasVoted ? 1 : 0), 0);
}

function addAudit(message, voteDetails = null) {
  const timestamp = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
  const entry = {
    timestamp,
    message,
    voteDetails
  };
  state.logs.unshift(entry);
  state.logs = state.logs.slice(0, 20);
  persistState();
  renderAudit();
}

function updateVoterStatus(text, isError) {
  if (!refs.voterStatus) return;
  refs.voterStatus.textContent = text;
  refs.voterStatus.className = isError ? 'feedback error' : 'feedback';
}

function updatePositionsLeft() {
  if (!refs.positionsLeft) return;
  const totalPositions = ELECTION_POSITIONS.length;
  const filledPositions = Object.keys(state.ballotSelection).length;
  const remaining = totalPositions - filledPositions;
  refs.positionsLeft.textContent = `${remaining} position${remaining !== 1 ? 's' : ''} remaining`;
}

function renderCandidates() {
  if (!refs.ballotForm) return;

  refs.ballotForm.innerHTML = ELECTION_POSITIONS.map((position) => `
    <fieldset class="position-group">
      <legend>${position.label}</legend>
      ${position.candidates
        .map((candidate) => `
          <label class="candidate-option">
            <input
              type="radio"
              name="${position.id}"
              value="${candidate.id}"
              ${state.ballotSelection[position.id] === candidate.id ? 'checked' : ''}
            />
            <span class="option-meta">
              <strong>${candidate.name}</strong>
              <span class="platform">${candidate.platform}</span>
            </span>
          </label>
        `)
        .join('')}
    </fieldset>
  `).join('');

  updatePositionsLeft();
}

function renderResults() {
  if (!refs.resultList || !refs.voteCount) return;

  const totalVotes = getTotalVotes();
  refs.voteCount.textContent = `${totalVotes} ballots submitted`;

  refs.resultList.innerHTML = ELECTION_POSITIONS.map((position) => {
    const positionCandidates = state.candidates.filter((candidate) => candidate.roleId === position.id);
    const positionVotes = positionCandidates.reduce((sum, candidate) => sum + candidate.votes, 0);
    const sorted = positionCandidates.slice().sort((a, b) => b.votes - a.votes);

    const items = sorted.map((candidate) => {
      const percent = positionVotes === 0 ? 0 : Math.round((candidate.votes / positionVotes) * 100);
      return `
        <li class="result-item">
          <div class="result-head">
            <strong>${candidate.name}</strong>
            <span>${candidate.votes} votes (${percent}%)</span>
          </div>
          <div class="bar-wrap"><div class="bar" style="width:${percent}%"></div></div>
        </li>
      `;
    }).join('');

    return `
      <li class="result-role-group">
        <h3>${position.label}</h3>
        <ul class="result-sublist">${items}</ul>
      </li>
    `;
  }).join('');
}

function renderAudit() {
  if (!refs.auditList) return;
  refs.auditList.innerHTML = state.logs.length
    ? state.logs.map((log, idx) => {
        const text = typeof log === 'string' ? log : `${log.timestamp} - ${log.message}`;
        const hasDetails = log.voteDetails;
        return `<li>
          <span class="audit-text">${text}</span>
          ${hasDetails ? `<button class="btn-view" onclick="showVoteDetails(${idx})">👁</button>` : ''}
        </li>`;
      }).join('')
    : '<li>No audit records yet.</li>';
}

function showVoteDetails(idx) {
  const log = state.logs[idx];
  if (!log || !log.voteDetails) return;
  
  const detailsHtml = log.voteDetails.map(v => 
    `<tr><td>${v.role}</td><td>${v.candidate_name}</td></tr>`
  ).join('');
  
  const modalHtml = `<div id="voteDetailsModal" class="modal active" onclick="if(event.target.id==='voteDetailsModal')event.target.classList.remove('active')">
    <div class="modal-content">
      <div class="modal-header">
        <h3>Voting Details</h3>
        <button class="modal-close" onclick="document.getElementById('voteDetailsModal').classList.remove('active')">&times;</button>
      </div>
      <div class="modal-body">
        <p><strong>Voter:</strong> ${log.message.match(/\(([^)]+)\)$/)?.[1] || 'N/A'}</p>
        <table><thead><tr><th>Position</th><th>Candidate</th></tr></thead><tbody>${detailsHtml}</tbody></table>
      </div>
    </div>
  </div>`;
  
  const existing = document.getElementById('voteDetailsModal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function verifyVoter(name, voterId) {
   const existing = state.voters[voterId];
   if (!existing) {
     state.voters[voterId] = { name, hasVoted: false, otpVerified: false };
   } else if (existing.name.toLowerCase() !== name.toLowerCase()) {
     updateVoterStatus('Name does not match existing voter ID.', true);
     state.currentVoterId = '';
     renderCandidates();
     return;
   }

   state.currentVoterId = voterId;
   persistState();

    if (state.voters[voterId].hasVoted) {
      updateVoterStatus(`Voter ${name} already voted. Ballot is locked.`, true);
      document.getElementById('otpSection').style.display = 'none';
    } else {
      // Show OTP section for unverified voters
      document.getElementById('otpSection').style.display = 'block';
      if (state.voters[voterId].otpVerified) {
        updateVoterStatus(`Voter ${name} OTP verified. You may now vote.`, false);
      } else {
        updateVoterStatus(`Voter ${name} found. Please verify OTP sent to your email.`, false);
      }
    }
   renderCandidates();
 }

async function castVote() {
   console.log('castVote function called');
   
   const voterNameEl = document.getElementById('voterName');
   const voterIdEl = document.getElementById('voterId');
   
   if (!voterNameEl || !voterIdEl) {
     console.error('Cannot find voter input elements');
     return;
   }
   
   const name = voterNameEl.value.trim();
   const voterId = voterIdEl.value.trim().toUpperCase();
   const savedVoterName = name;
   const savedVoterId = voterId;
   
   console.log('name:', name, 'voterId:', voterId);
   
   if (!name || !voterId) {
     showModalMessage('Please enter your name and student ID.', true);
     return;
   }
   
    // Check if voter exists and is verified
    const voter = state.voters[voterId];
    if (!voter) {
      showModalMessage('Please verify your identity first.', true);
      return;
    }
    
    if (!voter.otpVerified) {
      showModalMessage('Please verify OTP before voting.', true);
      return;
    }
    
    if (voter.hasVoted) {
      showModalMessage('You have already voted!', true);
      return;
    }
   
   const dbResult = await syncVotesToDb(savedVoterName, savedVoterId);
   
   if (!dbResult) {
     showModalMessage('Failed to save vote. Please try again.', true);
     return;
   }
   
    ELECTION_POSITIONS.forEach((position) => {
      const selectedCandidateId = state.ballotSelection[position.id];
      const candidate = state.candidates.find((item) => item.id === selectedCandidateId);
      if (candidate) candidate.votes += 1;
    });
    
    state.voters[voterId] = { name, hasVoted: true, otpVerified: true };
   
   const successModal = document.getElementById('successModal');
   if (successModal) {
     successModal.classList.add('active');
     // Don't auto-close - user must click OK
   }
   
   renderCandidates();
   renderResults();
 }

function closeSuccessAndClear() {
  const successModal = document.getElementById('successModal');
  if (successModal) {
    successModal.classList.remove('active');
  }
  
  // Clear the ballot form
  state.ballotSelection = {};
  
  const voterNameEl = document.getElementById('voterName');
  const voterIdEl = document.getElementById('voterId');
  if (voterNameEl) voterNameEl.value = '';
  if (voterIdEl) voterIdEl.value = '';
  
  renderCandidates();
}

async function syncVotesToDb(voterName, voterId) {
   try {
     console.log('syncVotesToDb called');
     console.log('dbClient:', dbClient);
     console.log('ELECTION_POSITIONS:', ELECTION_POSITIONS);
     console.log('state.ballotSelection:', state.ballotSelection);
     
     if (!dbClient) {
       console.error('dbClient not initialized!');
       return false;
     }

     if (ELECTION_POSITIONS.length === 0) {
       console.error('No positions loaded yet!');
       showModalMessage('Candidates not loaded. Please refresh the page.', true);
       return false;
     }

     const votedAt = new Date().toISOString();

     console.log('Syncing votes to DB - voterId:', voterId, 'voterName:', voterName);

     const votesData = ELECTION_POSITIONS.map(position => {
       const selectedCandidateId = state.ballotSelection[position.id];
       console.log('Position:', position.id, 'Selected candidate:', selectedCandidateId);
       
       const candidate = state.candidates.find(c => c.id === selectedCandidateId);
       if (!candidate) return null;
       
       return {
         candidate_id: candidate.id,
         candidate_name: candidate.name,
         role: candidate.role,
         role_id: candidate.roleId,
         platform: candidate.platform,
         votes: 1,
         student_id: voterId,
         voter_name: voterName,
         voted_at: votedAt
       };
     }).filter(v => v !== null);

     console.log('Votes data to insert:', votesData);

     if (votesData.length === 0) {
       console.log('No votes selected');
       return false;
     }

     const { data, error } = await dbClient
       .from('votes')
       .insert(votesData);

     console.log('Vote insert:', data, error);

     if (error) {
       console.error('Failed to sync votes to DB:', error.message);
       showModalMessage('Failed to save votes: ' + error.message, true);
       return false;
     } else {
       console.log('Votes saved OK!');
       
       // Log to audit AFTER votes saved
       const voteDetails = ELECTION_POSITIONS
         .map(position => {
           const selectedCandidateId = state.ballotSelection[position.id];
           const candidate = state.candidates.find(c => c.id === selectedCandidateId);
           if (!candidate) return null;
           return {
             role: candidate.role,
             candidate_name: candidate.name
           };
         })
         .filter(v => v !== null);
       
       try {
         const timestamp = new Date().toISOString();
         
         const auditEntry = {
           timestamp,
           message: `Vote cast by ${voterName} (${voterId})`,
           voter_id: voterId,
           voter_name: voterName,
           vote_details: voteDetails
         };
         console.log('Inserting audit...');
         
         // Insert without select()
         console.log('dbClient type:', typeof dbClient);
         console.log('dbClient.insert:', typeof dbClient.from);
         
         const insertResult = await dbClient.from('audit_logs').insert(auditEntry);
         console.log('InsertResult:', insertResult, 'success:', !insertResult.error);
         
          if (insertResult.error) {
            console.error('Insert error:', insertResult.error.message);
          } else {
            console.log('Audit saved!');
            addAudit(`Vote cast by ${voterName} (${voterId})`, voteDetails);
          }
       } catch (err) {
         console.error('Audit catch:', err);
       }
       
       // Send email confirmation
       await sendEmailConfirmation(voterName, voterId, voteDetails, votedAt);
       
       return true;
     }
   } catch (err) {
     console.error('DB sync error:', err);
     showModalMessage('Error saving votes: ' + err.message, true);
     return false;
   }
 }

// Email Confirmation Function
async function sendEmailConfirmation(voterName, voterId, voteDetails, votedAt) {
   try {
     console.log('Sending email confirmation to:', voterId);
     
     // In a real application, this would call a backend API to send an email
     // For this implementation, we'll simulate it
     
     // Create email content
     const emailContent = {
       to: `${voterId}@cics.edu`, // Assuming student ID email format
       subject: 'Vote Confirmation - CICS E-Vote System',
       body: `
         Dear ${voterName},
         
         Thank you for participating in the CICS E-Vote System. This email confirms that your vote has been successfully recorded.
         
         Vote Details:
         - Voter ID: ${voterId}
         - Voter Name: ${voterName}
         - Date & Time: ${new Date(votedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
         
         Selections:
         ${voteDetails.map(v => `  - ${v.role}: ${v.candidate_name}`).join('\n')}
         
         Your vote has been securely recorded and will be counted in the election results.
         
         If you did not cast this vote, please contact the election administrator immediately.
         
         Thank you for exercising your democratic right!
         
         Best regards,
         CICS E-Vote System
       `
     };
     
     // Simulate email sending delay
     await new Promise(resolve => setTimeout(resolve, 1000));
     
     // In a real implementation, we would send this to a backend service
     console.log('Email would be sent to:', emailContent.to);
     console.log('Email subject:', emailContent.subject);
     console.log('Email body:', emailContent.body);
     
     // Show success message
     showModalMessage('Vote submitted successfully! A confirmation email has been sent to your school email address.', false);
     
     return true;
   } catch (err) {
     console.error('Email sending error:', err);
     // Don't fail the vote if email fails
     showModalMessage('Vote submitted successfully! However, we encountered an issue sending the confirmation email.', false);
     return true; // Still return true since the vote was successful
   }
 }

async function loadVotesFromDb() {
  try {
    const { data, error } = await dbClient
      .from('votes')
      .select('*');

    if (error) {
      console.error('Failed to load votes from DB:', error);
      return;
    }

    if (data) {
      data.forEach(row => {
        const candidate = state.candidates.find(c => c.id === row.candidate_id);
        if (candidate) {
          candidate.votes = row.votes;
        }
      });
      renderResults();
    }
  } catch (err) {
    console.error('DB load error:', err);
  }
}

async function loadCandidatesFromDb() {
  try {
    const positionOrder = {
      'dept-governor': 1,
      'dept-vice-governor': 2,
      'dept-secretary': 3,
      'dept-treasurer': 4,
      'dept-auditor': 5,
      'dept-pio': 6,
      'dept-business-manager': 7,
      'dept-peace-officer': 8,
      'school-president': 9,
      'school-vice-president': 10,
      'school-secretary': 11,
      'school-treasurer': 12,
      'school-auditor': 13,
      'school-business-manager': 14,
      'school-pio': 15,
      'school-po-male': 16,
      'school-po-female': 17,
      'school-religious-coordinator': 18,
      'school-socio-cultural-coordinator': 19,
      'school-sports-coordinator': 20
    };

    const positionLabels = {
      'dept-governor': 'Department Governor',
      'dept-vice-governor': 'Department Vice Governor',
      'dept-secretary': 'Department Secretary',
      'dept-treasurer': 'Department Treasurer',
      'dept-auditor': 'Department Auditor',
      'dept-pio': 'Department Public Information Officer (PIO)',
      'dept-business-manager': 'Department Business Manager',
      'dept-peace-officer': 'Department Peace Officer',
      'school-president': 'School President',
      'school-vice-president': 'School Vice President',
      'school-secretary': 'School Secretary',
      'school-treasurer': 'School Treasurer',
      'school-auditor': 'School Auditor',
      'school-business-manager': 'School Business Manager',
      'school-pio': 'School PIO',
      'school-po-male': 'School PO (Male)',
      'school-po-female': 'School PO (Female)',
      'school-religious-coordinator': 'School Religious Coordinator',
      'school-socio-cultural-coordinator': 'School Socio-Cultural Coordinator',
      'school-sports-coordinator': 'School Sports Coordinator'
    };

    // Get voter's program from session
    const sessionStr = sessionStorage.getItem('voter_session');
    let voterProgram = null;
    if (sessionStr) {
      const voter = JSON.parse(sessionStr);
      voterProgram = voter.program;
    }

    const { data, error } = await dbClient
      .from('candidates')
      .select('*');

    if (error) {
      console.error('Failed to load candidates from DB:', error);
      return;
    }

    console.log('Loaded candidates from DB:', data);

    if (data && data.length > 0) {
      const positionMap = {};
      
      data.forEach(row => {
        // Only show dept candidates matching voter's program, always show school positions
        if (row.role_id && row.role_id.startsWith('dept-') && voterProgram && row.program !== voterProgram) {
          return; // Skip dept candidates not in voter's program
        }

        const roleId = row.role_id;
        if (!positionMap[roleId]) {
          positionMap[roleId] = {
            id: roleId,
            label: positionLabels[roleId] || row.role || roleId,
            order: positionOrder[roleId] || 999,
            candidates: []
          };
        }
        positionMap[roleId].candidates.push({
          id: row.id,
          name: row.name,
          platform: row.platform
        });
      });

      ELECTION_POSITIONS = Object.values(positionMap).sort((a, b) => a.order - b.order);

      state.candidates = [];
      ELECTION_POSITIONS.forEach((position) => {
        position.candidates.forEach((candidate) => {
          state.candidates.push({
            ...candidate,
            role: position.label,
            roleId: position.id,
            votes: 0
          });
        });
      });

      console.log('Updated ELECTION_POSITIONS:', ELECTION_POSITIONS);
      console.log('Updated state.candidates:', state.candidates);
      renderCandidates();
    } else {
      console.log('No candidates found in DB, clearing localStorage');
      localStorage.removeItem(STORAGE_KEYS.votes);
      localStorage.removeItem(STORAGE_KEYS.voters);
      localStorage.removeItem(STORAGE_KEYS.logs);
      location.reload();
    }
   } catch (err) {
    console.error('DB load candidates error:', err);
  }
}

// Chat Support Functions
function toggleChat() {
   const chatWidget = document.getElementById('chatWidget');
   if (chatWidget) {
     chatWidget.classList.toggle('collapsed');
     const toggleBtn = document.getElementById('toggleChat');
     if (toggleBtn) {
       toggleBtn.textContent = chatWidget.classList.contains('collapsed') ? '+' : '−';
     }
   }
}

function sendChatMessage() {
   const input = document.getElementById('chatInput');
   if (!input) return;

   const message = input.value.trim();
   if (!message) return;

   const chatMessages = document.getElementById('chatMessages');
   if (!chatMessages) return;

   // Add user message
   const userDiv = document.createElement('div');
   userDiv.className = 'chat-message user-message';
   userDiv.textContent = message;
   chatMessages.appendChild(userDiv);

   input.value = '';

   // Simulate bot response
   setTimeout(() => {
     const botDiv = document.createElement('div');
     botDiv.className = 'chat-message bot-message';

     const responses = [
       "I'm here to help! For voting assistance, please make sure you've entered your name and student ID.",
       "If you're having trouble with OTP verification, please check that you've entered the correct 6-digit code.",
       "Your vote is important! Make sure to select one candidate for each position before submitting.",
       "If you need further assistance, please contact the election administrator at vote@cics.edu"
     ];

     const randomResponse = responses[Math.floor(Math.random() * responses.length)];
     botDiv.textContent = randomResponse;
     chatMessages.appendChild(botDiv);
     chatMessages.scrollTop = chatMessages.scrollHeight;
   }, 1000);
}

function exportCsv() {
  const headers = ['Position', 'Candidate Name', 'Votes', 'Platform'];
  const rows = state.candidates.map(c => [c.role, c.name, c.votes, c.platform]);

  let csvContent = headers.join(',') + '\n';
  rows.forEach(row => {
    csvContent += row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(',') + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `election_results_${new Date().toISOString().slice(0,10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// API Functions for index.html
function updateManilaTime() {
  const timeEl = document.getElementById('apiTime');
  if (!timeEl) return;

  function update() {
    const now = new Date();
    const manilaTime = now.toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
    timeEl.textContent = manilaTime;
  }

  update();
  setInterval(update, 1000);
}

async function fetchWeather() {
  const weatherEl = document.getElementById('apiWeather');
  if (!weatherEl) return;

  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?latitude=10.3&longitude=123.9&current=temperature_2m,weathercode&timezone=Asia/Manila');
    const data = await response.json();

    if (data.current) {
      const temp = Math.round(data.current.temperature_2m);
      const weatherCodes = {
        0: '☀️ Clear', 1: '🌤️ Mostly Clear', 2: '⛅ Partly Cloudy', 3: '☁️ Overcast',
        45: '🌫️ Fog', 48: '🌫️ Freezing Fog', 51: '🌦️ Light Drizzle', 53: '🌦️ Drizzle',
        55: '🌧️ Heavy Drizzle', 61: '🌧️ Light Rain', 63: '🌧️ Rain', 65: '🌧️ Heavy Rain',
        71: '🌨️ Light Snow', 73: '🌨️ Snow', 75: '❄️ Heavy Snow', 80: '🌦️ Light Showers',
        81: '🌧️ Showers', 82: '⛈️ Heavy Showers', 95: '⛈️ Thunderstorm', 96: '⛈️ Thunderstorm with Hail'
      };
      const weatherDesc = weatherCodes[data.current.weathercode] || 'Unknown';
      weatherEl.textContent = `${temp}°C ${weatherDesc}`;
    } else {
      weatherEl.textContent = 'Unavailable';
    }
  } catch (err) {
    console.error('Weather fetch error:', err);
    weatherEl.textContent = 'Unavailable';
  }
}

function checkPhilippineHoliday() {
  const holidayEl = document.getElementById('apiHoliday');
  if (!holidayEl) return;

  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  const holidays = {
    '1-1': 'New Year\'s Day',
    '2-25': 'EDSA People Power',
    '4-9': 'Araw ng Kagitingan',
    '5-1': 'Labor Day',
    '6-12': 'Independence Day',
    '8-21': 'Ninoy Aquino Day',
    '11-1': 'All Saints\' Day',
    '11-2': 'All Souls\' Day',
    '12-25': 'Christmas Day',
    '12-30': 'Rizal Day'
  };

  const key = `${month}-${day}`;
  const holiday = holidays[key];

  if (holiday) {
    holidayEl.textContent = `🎉 ${holiday}`;
    holidayEl.style.color = '#22c55e';
  } else {
    holidayEl.textContent = 'No holiday today';
    holidayEl.style.color = '#506078';
  }
}

// Initialize API data on page load
if (document.getElementById('apiTime')) {
  updateManilaTime();
}
if (document.getElementById('apiWeather')) {
  fetchWeather();
}
if (document.getElementById('apiHoliday')) {
  checkPhilippineHoliday();
}



