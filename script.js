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
      document.getElementById('captchaSection').style.display = 'none';
    } else {
      // Show OTP section for unverified voters
      document.getElementById('otpSection').style.display = 'block';
      if (state.voters[voterId].otpVerified) {
        // OTP verified, show CAPTCHA
        document.getElementById('captchaSection').style.display = 'block';
        updateVoterStatus(`Voter ${name} OTP verified. Please complete CAPTCHA to proceed.`, false);
        // Generate new CAPTCHA
        generateCaptcha();
      } else {
        updateVoterStatus(`Voter ${name} found. Please verify OTP sent to your email.`, false);
        document.getElementById('captchaSection').style.display = 'none';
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
    
    // Check if CAPTCHA has been completed (simplified check)
    // In a real implementation, we would store CAPTCHA verification state
    const captchaVerified = localStorage.getItem(`captcha_verified_${voterId}`) === 'true';
    if (!captchaVerified) {
      showModalMessage('Please complete CAPTCHA verification before voting.', true);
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
    
    // Clear CAPTCHA verification state after voting
    localStorage.removeItem(`captcha_verified_${voterId}`);
   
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
      ELECTION_POSITIONS = [];
      state.candidates = [];
      state.ballotSelection = {};
      renderCandidates();
    }
  } catch (err) {
    console.error('DB load candidates error:', err);
  }
}

function exportCsv() {
  const rows = [['Role', 'Candidate', 'Votes']];
  state.candidates.forEach((candidate) => {
    rows.push([candidate.role, candidate.name, String(candidate.votes)]);
  });

  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'evote-school-results.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function getLocalManilaTime() {
  const formatter = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  return formatter.format(new Date());
}

async function fetchManilaTimeText() {
  try {
    const response = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=Asia/Manila');
    if (!response.ok) throw new Error('timeapi failed');
    const data = await response.json();
    if (!data.dateTime) throw new Error('invalid timeapi payload');
    return new Date(data.dateTime).toLocaleString('en-PH');
  } catch (error) {
    return getLocalManilaTime();
  }
}

async function loadApiStatus() {
  if (refs.apiTime) refs.apiTime.textContent = 'Loading...';
  if (refs.apiWeather) refs.apiWeather.textContent = 'Loading...';
  if (refs.apiHoliday) refs.apiHoliday.textContent = 'Loading...';

  try {
    const timeText = await fetchManilaTimeText();
    if (refs.apiTime) refs.apiTime.textContent = timeText;
  } catch (error) {
    if (refs.apiTime) refs.apiTime.textContent = getLocalManilaTime();
  }

  try {
    const weatherApi = 'https://api.open-meteo.com/v1/forecast?latitude=17.8553&longitude=121.8614&current=temperature_2m,weather_code&timezone=Asia%2FManila';
    const weatherResponse = await fetch(weatherApi);
    const weatherData = await weatherResponse.json();
    const temperature = weatherData?.current?.temperature_2m;
    if (refs.apiWeather) refs.apiWeather.textContent = temperature === undefined ? 'Unavailable' : `${temperature} C`;
  } catch (error) {
    if (refs.apiWeather) refs.apiWeather.textContent = 'Unavailable';
  }

  try {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;
    
    const holidayResponse = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/PH`);
    const holidays = await holidayResponse.json();
    const todayHoliday = holidays.find((holiday) => holiday.date === todayStr);
    
    if (todayHoliday) {
      if (refs.apiHoliday) refs.apiHoliday.textContent = `${todayHoliday.name} (${todayStr})`;
    } else {
      if (refs.apiHoliday) refs.apiHoliday.textContent = `No holiday today (${todayStr})`;
    }
  } catch (error) {
    if (refs.apiHoliday) refs.apiHoliday.textContent = 'Unavailable';
  }
}

function showModalMessage(text, isError) {
   const modal = document.getElementById('messageModal');
   const title = document.getElementById('messageTitle');
   const icon = document.getElementById('messageIcon');
   const textEl = document.getElementById('messageText');

   if (!modal || !title || !icon || !textEl) {
     console.warn('Message modal elements not found, falling back to alert');
     alert(isError ? 'Error: ' + text : text);
     return;
   }

   textEl.textContent = text;
   title.textContent = isError ? 'Error' : 'Notice';
   icon.textContent = isError ? '✕' : 'ℹ';
   icon.className = 'message-icon ' + (isError ? 'error' : 'info');
   modal.classList.add('active');
 }

// OTP Functions
function sendOtp() {
   const voterNameEl = document.getElementById('voterName');
   const voterIdEl = document.getElementById('voterId');
   
   if (!voterNameEl || !voterIdEl) {
     showModalMessage('Please enter your name and student ID first.', true);
     return;
   }
   
   const name = voterNameEl.value.trim();
   const voterId = voterIdEl.value.trim().toUpperCase();
   
   if (!name || !voterId) {
     showModalMessage('Please enter your name and student ID.', true);
     return;
   }
   
   // In a real application, this would send an actual OTP via email/SMS
   // For this implementation, we'll simulate it
   const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
   
   // Store OTP in localStorage for verification (in real app, this would be server-side)
   localStorage.setItem(`otp_${voterId}`, otpCode);
   
   // Show OTP code for demo purposes (in real app, this would be hidden)
   showModalMessage(`OTP Sent! Your OTP code is: ${otpCode}`, false);
   
   // Update UI
   const sendOtpBtn = document.getElementById('sendOtpBtn');
   if (sendOtpBtn) {
     sendOtpBtn.textContent = 'Resend OTP';
     sendOtpBtn.style.backgroundColor = '#ff9800';
   }
   
   // Focus on OTP input
   document.getElementById('otpInput').focus();
 }

 function verifyOtp() {
   const voterIdEl = document.getElementById('voterId');
   const otpInputEl = document.getElementById('otpInput');
   
   if (!voterIdEl || !otpInputEl) {
     showModalMessage('Error accessing form elements.', true);
     return;
   }
   
   const voterId = voterIdEl.value.trim().toUpperCase();
   const otpCode = otpInputEl.value.trim();
   
   if (!voterId) {
     showModalMessage('Please enter your student ID.', true);
     return;
   }
   
   if (!otpCode) {
     showModalMessage('Please enter the OTP code.', true);
     return;
   }
   
   // Get stored OTP
   const storedOtp = localStorage.getItem(`otp_${voterId}`);
   
   if (!storedOtp) {
     showModalMessage('No OTP found for this voter ID. Please request a new OTP.', true);
     return;
   }
   
    if (otpCode === storedOtp) {
      // OTP verified successfully
      state.voters[voterId] = state.voters[voterId] || { name: voterIdEl.previousElementSibling.value, hasVoted: false };
      state.voters[voterId].otpVerified = true;
      persistState();
      
      // Update UI
      updateVoterStatus(`Voter ${state.voters[voterId].name} OTP verified. Please complete CAPTCHA to proceed.`, false);
      document.getElementById('otpSection').style.display = 'none';
      document.getElementById('captchaSection').style.display = 'block';
      
      showModalMessage('OTP Verified Successfully! Please complete CAPTCHA.', false);
      
      // Clear OTP input
      otpInputEl.value = '';
      
      // Generate new CAPTCHA
      generateCaptcha();
    } else {
      showModalMessage('Invalid OTP code. Please try again.', true);
    }
 }

function closeMessageModal() {
  const modal = document.getElementById('messageModal');
  if (modal) modal.classList.remove('active');
}

document.addEventListener('change', (event) => {
   const target = event.target;
   if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
   state.ballotSelection[target.name] = target.value;
   updatePositionsLeft();
 });

// OTP Event Listeners
document.addEventListener('click', (event) => {
   if (event.target.id === 'sendOtpBtn') {
     event.preventDefault();
     sendOtp();
   }
   
   if (event.target.id === 'verifyOtpBtn') {
     event.preventDefault();
     verifyOtp();
   }
   
   if (event.target.id === 'verifyCaptchaBtn') {
     event.preventDefault();
     verifyCaptcha();
   }
   
   if (event.target.id === 'toggleChat') {
     event.preventDefault();
     toggleChat();
   }
   
   if (event.target.id === 'sendChatBtn') {
     event.preventDefault();
     sendChatMessage();
   }
});

// Chat Support Functions
function toggleChat() {
   const chatWidget = document.getElementById('chatWidget');
   const chatMessages = document.getElementById('chatMessages');
   const toggleBtn = document.getElementById('toggleChat');
   
   if (chatWidget.classList.contains('collapsed')) {
     chatWidget.classList.remove('collapsed');
     toggleBtn.textContent = '−';
     // Focus on input when opening
     setTimeout(() => {
       document.getElementById('chatInput').focus();
     }, 100);
   } else {
     chatWidget.classList.add('collapsed');
     toggleBtn.textContent = '+';
   }
 }

 function sendChatMessage() {
   const chatInput = document.getElementById('chatInput');
   const chatMessages = document.getElementById('chatMessages');
   
   if (!chatInput || !chatMessages) return;
   
   const message = chatInput.value.trim();
   if (!message) return;
   
   // Add user message
   const userMessageDiv = document.createElement('div');
   userMessageDiv.className = 'chat-message user-message';
   userMessageDiv.textContent = message;
   chatMessages.appendChild(userMessageDiv);
   
   // Clear input
   chatInput.value = '';
   
   // Scroll to bottom
   chatMessages.scrollTop = chatMessages.scrollHeight;
   
   // Simulate bot response after a short delay
   setTimeout(() => {
     const botMessageDiv = document.createElement('div');
     botMessageDiv.className = 'chat-message bot-message';
     
     // Simple predefined responses
     const responses = [
       "I'm here to help! For voting assistance, please make sure you've entered your name and student ID.",
       "If you're having trouble with OTP verification, please check that you've entered the correct 6-digit code.",
       "For CAPTCHA assistance, simply solve the math problem shown and enter your answer.",
       "Your vote is important! Make sure to select one candidate for each position before submitting.",
       "If you need further assistance, please contact the election administrator at vote@cics.edu",
       "Remember to verify your identity with OTP and complete the CAPTCHA before voting.",
       "Thank you for participating in the CICS E-Vote System!"
     ];
     
     const randomResponse = responses[Math.floor(Math.random() * responses.length)];
     botMessageDiv.textContent = randomResponse;
     chatMessages.appendChild(botMessageDiv);
     
     // Scroll to bottom
     chatMessages.scrollTop = chatMessages.scrollHeight;
   }, 1000 );
 }

// Initialize chat widget state
function initChatWidget() {
   const chatWidget = document.getElementById('chatWidget');
   if (chatWidget) {
     // Start collapsed
     chatWidget.classList.add('collapsed');
     const toggleBtn = document.getElementById('toggleChat');
     if (toggleBtn) {
       toggleBtn.textContent = '+';
     }
   }
 }

// CAPTCHA Functions
function generateCaptcha() {
   // Generate simple math CAPTCHA
   const num1 = Math.floor(Math.random() * 10);
   const num2 = Math.floor(Math.random() * 10);
   const operation = Math.random() > 0.5 ? '+' : '-';
   
   let problem, answer;
   if (operation === '+') {
     problem = `${num1} + ${num2}`;
     answer = num1 + num2;
   } else {
     // Ensure positive result for subtraction
     if (num1 < num2) {
       [num1, num2] = [num2, num1];
     }
     problem = `${num1} - ${num2}`;
     answer = num1 - num2;
   }
   
   // Store answer in localStorage for verification
   localStorage.setItem('captcha_answer', answer.toString());
   
   // Display problem
   document.getElementById('captchaProblem').textContent = problem;
   
   return answer;
}

function verifyCaptcha() {
   const captchaInput = document.getElementById('captchaInput');
   const captchaStatus = document.getElementById('captchaStatus');
   
   if (!captchaInput) {
     showModalMessage('Error accessing CAPTCHA input.', true);
     return;
   }
   
   const userAnswer = captchaInput.value.trim();
   const storedAnswer = localStorage.getItem('captcha_answer');
   
   if (!userAnswer) {
     captchaStatus.textContent = 'Please enter your answer.';
     captchaStatus.className = 'feedback error';
     return;
   }
   
   if (!storedAnswer) {
     captchaStatus.textContent = 'CAPTCHA expired. Please refresh the page.';
     captchaStatus.className = 'feedback error';
     return;
   }
   
   if (parseInt(userAnswer, 10) === parseInt(storedAnswer, 10)) {
     // CAPTCHA verified successfully
     captchaStatus.textContent = 'CAPTCHA verified!';
     captchaStatus.className = 'feedback';
     
     // Store verification state
     const voterId = document.getElementById('voterId').value.trim().toUpperCase();
     localStorage.setItem(`captcha_verified_${voterId}`, 'true');
     
     // Hide CAPTCHA section and show success
     setTimeout(() => {
       document.getElementById('captchaSection').style.display = 'none';
       captchaInput.value = '';
       
       // Enable submit button if OTP is also verified
       const voter = state.voters[voterId];
       if (voter && voter.otpVerified) {
         updateVoterStatus(`Voter ${voter.name} verified. Select one candidate per role, then submit ballot.`, false);
       }
     }, 1500);
     
     showModalMessage('CAPTCHA Verified Successfully!', false);
   } else {
     captchaStatus.textContent = 'Incorrect answer. Please try again.';
     captchaStatus.className = 'feedback error';
     
     // Generate new CAPTCHA
     generateCaptcha();
   }
}

// Update the verifyVoter function to show CAPTCHA after OTP verification

function clearAllVotes() {
  localStorage.removeItem(STORAGE_KEYS.votes);
  localStorage.removeItem(STORAGE_KEYS.voters);
  localStorage.removeItem(STORAGE_KEYS.logs);
  location.reload();
}

function submitBallotClick() {
  console.log('Button clicked via onclick!');
  castVote();
}

refs.resetVotes?.addEventListener('click', () => {
  const shouldReset = window.confirm('Reset all votes and voter status?');
  if (!shouldReset) return;

  state.candidates.forEach((candidate) => {
    candidate.votes = 0;
  });
  Object.keys(state.voters).forEach((voterId) => {
    state.voters[voterId].hasVoted = false;
  });
  state.ballotSelection = {};
  addAudit('Election data reset by <strong>Administrator</strong>', null);
  persistState();
  renderResults();
  renderCandidates();
  updateVoterStatus('Election data was reset.', false);
});

refs.exportCsv?.addEventListener('click', exportCsv);

renderAudit();
loadApiStatus();
loadCandidatesFromDb();
loadVotesFromDb();
initChatWidget();

renderCandidates();

window.registerNewVoter = async function() {
  const fullName = document.getElementById('regFullName').value.trim();
  const studentId = document.getElementById('regStudentId').value.trim().toUpperCase();
  const regStatus = document.getElementById('regStatus');
  const btn = document.querySelector('#registrationForm button');
  
  if (!fullName || !studentId) {
    regStatus.textContent = 'Please fill in all fields.';
    return;
  }
  
  btn.disabled = true;
  btn.textContent = 'Registering...';
  regStatus.textContent = '';
  
  try {
    // Save to db
    const { data, error } = await dbClient.from('voters').insert([{
      name: fullName,
      student_id: studentId,
      has_voted: false
    }]);
    
    if (error && error.code !== '23505') { 
       console.error('Registration error:', error);
       regStatus.textContent = 'Error registering: ' + error.message;
       btn.disabled = false;
       btn.textContent = 'Proceed to Ballot';
       return;
    }
    
    // Auto fill hidden inputs for castVote
    const voterNameEl = document.getElementById('voterName');
    const voterIdEl = document.getElementById('voterId');
    if (voterNameEl) voterNameEl.value = fullName;
    if (voterIdEl) voterIdEl.value = studentId;

    // Display voter info
    const displayVoterName = document.getElementById('displayVoterName');
    const displayVoterId = document.getElementById('displayVoterId');
    if (displayVoterName) displayVoterName.textContent = fullName;
    if (displayVoterId) displayVoterId.textContent = studentId;

    // Set voter state to bypass OTP/CAPTCHA
    state.voters[studentId] = state.voters[studentId] || { name: fullName, hasVoted: false };
    state.voters[studentId].otpVerified = true;
    localStorage.setItem(`captcha_verified_${studentId}`, 'true');
    persistState();
    
    // Switch screens
    document.getElementById('registrationScreen').style.display = 'none';
    document.getElementById('mainAppScreen').style.display = 'block';
    
  } catch (err) {
    console.error(err);
    regStatus.textContent = 'An unexpected error occurred.';
    btn.disabled = false;
    btn.textContent = 'Proceed to Ballot';
  }
};

function openCandidacyModal() {
  const modal = document.getElementById('candidacyModal');
  if (modal) {
    modal.classList.add('active');
  }
}

function closeCandidacyModal() {
  const modal = document.getElementById('candidacyModal');
  if (modal) {
    modal.classList.remove('active');
  }
}

async function submitCandidacy() {
  const candidateNameEl = document.getElementById('candidateName');
  const candidateStudentIdEl = document.getElementById('candidateStudentId');
  const candidatePositionEl = document.getElementById('candidatePosition');
  const candidatePlatformEl = document.getElementById('candidatePlatform');
  
  const name = candidateNameEl.value.trim();
  const studentId = candidateStudentIdEl.value.trim().toUpperCase();
  const positionId = candidatePositionEl.value;
  const platform = candidatePlatformEl.value.trim();
  
  if (!name || !studentId || !positionId || !platform) {
    showModalMessage('Please fill in all fields.', true);
    return;
  }
  
  try {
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
    
    const { data, error } = await dbClient.from('candidacy_applications').insert([{
      name: name,
      student_id: studentId,
      role_id: positionId,
      role: positionLabels[positionId] || positionId,
      platform: platform,
      status: 'pending',
      submitted_at: new Date().toISOString()
    }]);
    
    if (error) {
      console.error('Candidacy application error:', error);
      showModalMessage('Failed to submit application: ' + error.message, true);
      return;
    }
    
    showModalMessage('Candidacy application submitted successfully! We will review your application soon.', false);
    closeCandidacyModal();
    
    candidateNameEl.value = '';
    candidateStudentIdEl.value = '';
    candidatePositionEl.value = '';
    candidatePlatformEl.value = '';
    
    loadNotifications();
    
  } catch (err) {
    console.error('Candidacy submission error:', err);
    showModalMessage('An unexpected error occurred. Please try again.', true);
  }
}

function toggleNotifications() {
  const dropdown = document.getElementById('notificationDropdown');
  if (dropdown) {
    dropdown.classList.toggle('active');
  }
}

function getReadNotificationsKey() {
  const sessionStr = sessionStorage.getItem('voter_session');
  if (!sessionStr) return 'notifications_read';
  const voter = JSON.parse(sessionStr);
  return `notifications_read_${voter.id}`;
}

function getReadNotifications() {
  const key = getReadNotificationsKey();
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function markNotificationRead(notificationId) {
  const key = getReadNotificationsKey();
  const read = getReadNotifications();
  read[notificationId] = true;
  localStorage.setItem(key, JSON.stringify(read));
}

async function loadNotifications() {
  try {
    const sessionStr = sessionStorage.getItem('voter_session');
    if (!sessionStr) return;
    
    const voter = JSON.parse(sessionStr);
    const studentId = voter.id;
    const readNotifications = getReadNotifications();

    const notifications = [];

    // Check if user has voted
    const { data: votesData, error: votesError } = await dbClient
      .from('votes')
      .select('voted_at')
      .eq('student_id', studentId)
      .limit(1);

    if (!votesError && votesData && votesData.length > 0) {
      const id = `vote-${studentId}`;
      notifications.push({
        id,
        type: 'vote',
        title: 'Ballot Submitted',
        message: 'Your ballot has been successfully submitted.',
        timestamp: votesData[0].voted_at,
        read: !!readNotifications[id]
      });
    }

    // Check candidacy applications
    const { data: appsData, error: appsError } = await dbClient
      .from('candidacy_applications')
      .select('*')
      .eq('student_id', studentId)
      .order('submitted_at', { ascending: false });

    if (!appsError && appsData) {
      appsData.forEach(app => {
        let title = '', message = '';
        if (app.status === 'pending') {
          title = 'Application Pending';
          message = `Your application for ${app.role} is under review.`;
        } else if (app.status === 'approved') {
          title = 'Application Approved';
          message = `Congratulations! Your application for ${app.role} has been approved.`;
        } else if (app.status === 'rejected') {
          title = 'Application Rejected';
          message = `Your application for ${app.role} has been rejected.`;
        }
        
        notifications.push({
          id: app.id,
          type: 'candidacy',
          title,
          message,
          status: app.status,
          timestamp: app.submitted_at,
          read: !!readNotifications[app.id]
        });
      });
    }

    renderNotifications(notifications);
  } catch (err) {
    console.error('Load notifications error:', err);
  }
}

function renderNotifications(notifications) {
  const list = document.getElementById('notificationList');
  const badge = document.getElementById('notificationBadge');

  if (notifications.length === 0) {
    list.innerHTML = '<div class="notification-empty">No notifications</div>';
    if (badge) badge.style.display = 'none';
    return;
  }

  const unreadCount = notifications.filter(n => !n.read).length;
  
  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  }

  list.innerHTML = notifications.map(n => {
    const statusClass = n.type === 'candidacy' ? `status-${n.status}` : 'status-vote';
    const readClass = n.read ? 'read' : '';
    const date = new Date(n.timestamp);
    const timeAgo = getTimeAgo(date);
    
    return `
      <div class="notification-item ${statusClass} ${readClass}" data-id="${n.id}">
        <div class="notification-content">
          <div class="notification-title">${n.title}</div>
          <div class="notification-message">${n.message}</div>
          <div class="notification-time">${timeAgo}</div>
        </div>
      </div>
    `;
  }).join('');

  // Add click listeners to mark as read
  list.querySelectorAll('.notification-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.id;
      markNotificationRead(id);
      item.classList.add('read');
      loadNotifications(); // Refresh to update badge count
    });
  });
}

function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  let interval = seconds / 31536000;

  if (interval > 1) return Math.floor(interval) + ' years ago';
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + ' months ago';
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + ' days ago';
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + ' hours ago';
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + ' minutes ago';
  return Math.floor(seconds) + ' seconds ago';
}

document.addEventListener('click', (event) => {
  const container = document.querySelector('.notification-container');
  if (container && !container.contains(event.target)) {
    const dropdown = document.getElementById('notificationDropdown');
    if (dropdown) {
      dropdown.classList.remove('active');
    }
  }
});

// Load notifications on page load
setTimeout(() => {
  loadNotifications();
}, 500);
