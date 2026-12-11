/**
 * ============================================================================
 * HMC CLUB MANAGEMENT - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Triển khai dưới dạng Web App:
 *   - Execute as: Me (Chủ sở hữu Google Sheet)
 *   - Who has access: Anyone (Bất kỳ ai)
 *
 * Giao thức:
 *   - POST Content-Type: text/plain;charset=utf-8 (tránh CORS preflight OPTIONS)
 *   - Body JSON: { action: string, token?: string, payload?: object }
 *   - Response JSON:
 *       Success: { ok: true, data: ... }
 *       Error:   { ok: false, status: 400|401|403|404|409|500|503, error: string }
 * ============================================================================
 */

var APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
var MONTHLY_FEE_AMOUNT = 30000;
var TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 ngày

var SHEET_NAMES = {
  MEMBERS: 'Members',
  ATTENDANCE: 'Attendance',
  MONTHLY_FEES: 'MonthlyFees',
  FUND_TRANSACTIONS: 'FundTransactions',
  USERS: 'Users'
};

var HEADERS = {
  MEMBERS: ['Họ tên', 'Lớp', 'Chức vụ', 'id', 'active'],
  ATTENDANCE: ['id', 'date', 'member_id', 'member_name', 'class_name', 'status', 'reason', 'recorded_by', 'updated_at'],
  MONTHLY_FEES: ['id', 'month', 'member_id', 'member_name', 'class_name', 'amount', 'paid', 'paid_date', 'transaction_id', 'recorded_by'],
  FUND_TRANSACTIONS: ['id', 'type', 'amount', 'date', 'month', 'actor_name', 'member_id', 'reason', 'created_by', 'created_at'],
  USERS: ['username', 'password_hash', 'salt', 'display_name', 'role', 'active']
};

var VALID_ROLES = {
  admin: true,
  treasurer: true,
  staff: true
};

var VALID_ATTENDANCE_STATUSES = {
  present: true,
  absent_excused: true,
  absent_unexcused: true,
  late: true
};

var VALID_TX_TYPES = {
  monthly_fee: true,
  deposit: true,
  withdraw: true,
  admin_adjust: true
};

/**
 * Hàm chạy thử / khởi tạo thủ công từ Apps Script Editor để cấp quyền & tạo sẵn 5 tab.
 */
function setupDatabase() {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);
    getOrCreateAuthSecret_();
    return {
      ok: true,
      spreadsheetName: ss.getName(),
      sheets: Object.keys(SHEET_NAMES).map(function (k) { return SHEET_NAMES[k]; })
    };
  });
}

/**
 * Health check endpoint (GET).
 */
function doGet(e) {
  try {
    return jsonResponse_({
      ok: true,
      status: 200,
      service: 'HMC Club Management GAS API',
      version: '1.0.0',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return errorResponse_(500, err && err.message ? err.message : 'Internal server error');
  }
}

/**
 * Main JSON API endpoint (POST text/plain).
 */
function doPost(e) {
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!rawBody) {
      return errorResponse_(400, 'Thiếu dữ liệu yêu cầu (empty body)');
    }

    var req;
    try {
      req = JSON.parse(rawBody);
    } catch (parseErr) {
      return errorResponse_(400, 'Dữ liệu JSON không hợp lệ');
    }

    if (!req || typeof req !== 'object' || !req.action) {
      return errorResponse_(400, 'Thiếu tham số action');
    }

    var action = String(req.action).trim();
    var token = req.token ? String(req.token).trim() : '';
    var payload = req.payload && typeof req.payload === 'object' ? req.payload : {};

    var result = dispatchAction_(action, token, payload);
    return jsonResponse_({
      ok: true,
      data: result
    });
  } catch (err) {
    if (err && err.isApiError) {
      return errorResponse_(err.status || 400, err.message);
    }
    return errorResponse_(500, err && err.message ? String(err.message) : 'Lỗi máy chủ Apps Script');
  }
}

/* ============================================================================
 * ROUTING & DISPATCH
 * ============================================================================ */

function dispatchAction_(action, token, payload) {
  // Public auth endpoint
  if (action === 'auth.login') {
    return handleAuthLogin_(payload);
  }

  // All other actions require valid authenticated user
  var user = authenticateToken_(token);

  switch (action) {
    case 'auth.me':
      return { user: toAuthUser_(user) };

    case 'members.list':
      return handleMembersList_(user, payload);
    case 'members.save':
      requireRole_(user, ['admin']);
      return handleMembersSave_(user, payload);
    case 'members.delete':
      requireRole_(user, ['admin']);
      return handleMembersDelete_(user, payload);

    case 'attendance.getByDate':
      return handleAttendanceGetByDate_(user, payload);
    case 'attendance.saveBatch':
      return handleAttendanceSaveBatch_(user, payload);
    case 'attendance.deleteDate':
      requireRole_(user, ['admin']);
      return handleAttendanceDeleteDate_(user, payload);

    case 'fund.getOverview':
      return handleFundGetOverview_(user, payload);
    case 'fund.markMonthlyPaid':
      requireRole_(user, ['treasurer', 'admin']);
      return handleFundMarkMonthlyPaid_(user, payload);
    case 'fund.unmarkMonthlyPaid':
      requireRole_(user, ['admin']);
      return handleFundUnmarkMonthlyPaid_(user, payload);
    case 'fund.addTransaction':
      requireRole_(user, ['treasurer', 'admin']);
      return handleFundAddTransaction_(user, payload);
    case 'fund.updateTransaction':
      requireRole_(user, ['admin']);
      return handleFundUpdateTransaction_(user, payload);
    case 'fund.deleteTransaction':
      requireRole_(user, ['admin']);
      return handleFundDeleteTransaction_(user, payload);

    case 'users.list':
      requireRole_(user, ['admin']);
      return handleUsersList_(user);
    case 'users.save':
      requireRole_(user, ['admin']);
      return handleUsersSave_(user, payload);
    case 'users.delete':
      requireRole_(user, ['admin']);
      return handleUsersDelete_(user, payload);

    default:
      throw apiError_(400, 'Action không được hỗ trợ: ' + action);
  }
}

/* ============================================================================
 * AUTH HANDLERS & TOKEN SECURITY (HMAC-SHA256 + SALTED SHA-256)
 * ============================================================================ */

function handleAuthLogin_(payload) {
  var username = String(payload.username || '').trim();
  var password = String(payload.password || '');

  if (!username || !password) {
    throw apiError_(400, 'Vui lòng nhập tên đăng nhập và mật khẩu');
  }

  var ss = ensureReadyWithOptionalLock_();
  var users = readUsers_(ss);
  var found = findUserByUsername_(users, username);

  if (!found) {
    throw apiError_(401, 'Sai tên đăng nhập hoặc mật khẩu');
  }

  if (!found.active) {
    throw apiError_(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ Quản trị viên.');
  }

  var computedHash = sha256Hex_(found.salt + password);
  if (!constantTimeEquals_(computedHash, found.passwordHash)) {
    throw apiError_(401, 'Sai tên đăng nhập hoặc mật khẩu');
  }

  var token = signAuthToken_(found);
  return {
    token: token,
    user: toAuthUser_(found)
  };
}

function authenticateToken_(token) {
  if (!token) {
    throw apiError_(401, 'Phiên đăng nhập không hợp lệ hoặc chưa đăng nhập');
  }

  var parts = token.split('.');
  if (parts.length !== 3) {
    throw apiError_(401, 'Token không hợp lệ');
  }

  var signingInput = parts[0] + '.' + parts[1];
  var providedSig = parts[2];
  var secret = getOrCreateAuthSecret_();
  var expectedSig = hmacSha256Base64Url_(signingInput, secret);

  if (!constantTimeEquals_(providedSig, expectedSig)) {
    throw apiError_(401, 'Token chữ ký không hợp lệ');
  }

  var claims;
  try {
    var payloadJson = base64UrlDecodeToString_(parts[1]);
    claims = JSON.parse(payloadJson);
  } catch (e) {
    throw apiError_(401, 'Không thể giải mã token');
  }

  var nowSec = Math.floor(Date.now() / 1000);
  if (!claims || !claims.sub || !claims.exp || Number(claims.exp) < nowSec) {
    throw apiError_(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  }

  var ss = ensureReadyWithOptionalLock_();
  var users = readUsers_(ss);
  var user = findUserByUsername_(users, claims.sub);

  if (!user) {
    throw apiError_(401, 'Tài khoản không còn tồn tại');
  }
  if (!user.active) {
    throw apiError_(403, 'Tài khoản đã bị vô hiệu hóa');
  }

  return user;
}

function requireRole_(user, allowedRoles) {
  if (!user || allowedRoles.indexOf(user.role) === -1) {
    throw apiError_(403, 'Bạn không có quyền thực hiện thao tác này');
  }
}

function signAuthToken_(user) {
  var nowSec = Math.floor(Date.now() / 1000);
  var header = { alg: 'HS256', typ: 'JWT' };
  var claims = {
    sub: user.username,
    role: user.role,
    displayName: user.displayName,
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS
  };

  var headerB64 = base64UrlEncodeString_(JSON.stringify(header));
  var payloadB64 = base64UrlEncodeString_(JSON.stringify(claims));
  var signingInput = headerB64 + '.' + payloadB64;
  var secret = getOrCreateAuthSecret_();
  var sigB64 = hmacSha256Base64Url_(signingInput, secret);

  return signingInput + '.' + sigB64;
}

function getOrCreateAuthSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('AUTH_SECRET');
  if (secret) {
    return secret;
  }
  return withLock_(function () {
    var existing = props.getProperty('AUTH_SECRET');
    if (existing) {
      return existing;
    }
    var generated = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('AUTH_SECRET', generated);
    return generated;
  });
}

function toAuthUser_(user) {
  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role
  };
}

/* ============================================================================
 * MEMBERS HANDLERS
 * ============================================================================ */

function handleMembersList_(user, payload) {
  var ss = ensureReadyWithOptionalLock_();
  var allMembers = readMembers_(ss);
  var includeInactive = user.role === 'admin' && payload.includeInactive !== false;

  var list = allMembers.filter(function (m) {
    return includeInactive ? true : m.active;
  });

  return { members: list };
}

function handleMembersSave_(user, payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var id = payload.id ? String(payload.id).trim() : '';
    var fullName = String(payload.fullName || '').trim();
    var className = String(payload.className || '').trim();
    var position = String(payload.position || '').trim();

    if (!fullName) {
      throw apiError_(400, 'Họ tên thành viên không được để trống');
    }
    if (!className) {
      throw apiError_(400, 'Lớp không được để trống');
    }
    if (!position) {
      throw apiError_(400, 'Chức vụ không được để trống');
    }

    var sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var table = readTableByHeaders_(sheet, HEADERS.MEMBERS);
    var colIdx = table.colIndex;

    if (id) {
      var targetRowNumber = -1;
      var currentActive = true;
      for (var i = 0; i < table.rows.length; i++) {
        if (String(table.rows[i].data['id']).trim() === id) {
          targetRowNumber = table.rows[i].rowNumber;
          currentActive = toBool_(table.rows[i].data['active'], true);
          break;
        }
      }
      if (targetRowNumber === -1) {
        throw apiError_(404, 'Không tìm thấy thành viên: ' + id);
      }

      var nextActive = payload.active !== undefined ? toBool_(payload.active, true) : currentActive;
      setRowValuesByHeader_(sheet, targetRowNumber, colIdx, {
        'Họ tên': fullName,
        'Lớp': className,
        'Chức vụ': position,
        'id': id,
        'active': nextActive
      });

      return {
        member: {
          id: id,
          fullName: fullName,
          className: className,
          position: position,
          active: nextActive
        }
      };
    }

    // Create new member
    var existingIds = table.rows.map(function (r) {
      return String(r.data['id'] || '').trim();
    });
    var newId = generateNextMemberId_(existingIds);
    var active = payload.active !== undefined ? toBool_(payload.active, true) : true;

    appendRowByHeader_(sheet, colIdx, {
      'Họ tên': fullName,
      'Lớp': className,
      'Chức vụ': position,
      'id': newId,
      'active': active
    });

    return {
      member: {
        id: newId,
        fullName: fullName,
        className: className,
        position: position,
        active: active
      }
    };
  });
}

function handleMembersDelete_(user, payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var id = String(payload.id || '').trim();
    if (!id) {
      throw apiError_(400, 'Thiếu mã thành viên (id)');
    }

    var sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var table = readTableByHeaders_(sheet, HEADERS.MEMBERS);

    for (var i = 0; i < table.rows.length; i++) {
      if (String(table.rows[i].data['id']).trim() === id) {
        if (payload.hard === true) {
          sheet.deleteRow(table.rows[i].rowNumber);
        } else {
          setRowValuesByHeader_(sheet, table.rows[i].rowNumber, table.colIndex, {
            'active': false
          });
        }
        return { deleted: true, id: id };
      }
    }

    throw apiError_(404, 'Không tìm thấy thành viên: ' + id);
  });
}

/* ============================================================================
 * ATTENDANCE HANDLERS
 * ============================================================================ */

function handleAttendanceGetByDate_(user, payload) {
  var date = payload.date ? String(payload.date).trim() : todayStr_();
  validateDateStr_(date, 'Ngày điểm danh');

  var ss = ensureReadyWithOptionalLock_();
  var allRecords = readAttendance_(ss);

  var dateSet = {};
  var records = [];
  for (var i = 0; i < allRecords.length; i++) {
    var rec = allRecords[i];
    if (rec.date) {
      dateSet[rec.date] = true;
    }
    if (rec.date === date) {
      records.push(rec);
    }
  }

  var availableDates = Object.keys(dateSet).sort(function (a, b) {
    return a < b ? 1 : (a > b ? -1 : 0);
  });

  return {
    records: records,
    availableDates: availableDates
  };
}

function handleAttendanceSaveBatch_(user, payload) {
  var date = payload.date ? String(payload.date).trim() : '';
  validateDateStr_(date, 'Ngày điểm danh');

  if (!Array.isArray(payload.records)) {
    throw apiError_(400, 'Danh sách điểm danh không hợp lệ');
  }

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var members = readMembers_(ss);
    var memberMap = {};
    for (var m = 0; m < members.length; m++) {
      memberMap[members[m].id] = members[m];
    }

    var nowIso = new Date().toISOString();
    var validated = [];

    for (var i = 0; i < payload.records.length; i++) {
      var item = payload.records[i];
      if (!item || typeof item !== 'object') {
        throw apiError_(400, 'Dữ liệu điểm danh không hợp lệ');
      }

      var memberId = String(item.memberId || '').trim();
      var member = memberMap[memberId];
      if (!member) {
        throw apiError_(400, 'Thành viên không tồn tại: ' + memberId);
      }

      var status = String(item.status || '').trim();
      if (!VALID_ATTENDANCE_STATUSES[status]) {
        throw apiError_(400, 'Trạng thái điểm danh không hợp lệ: ' + status);
      }

      var reason = String(item.reason || '').trim();
      if (status === 'present') {
        reason = '';
      }

      // RBAC: staff & treasurer bắt buộc nhập lý do khi vắng; admin được lưu trực tiếp không bắt buộc lý do
      if (user.role !== 'admin' && (status === 'absent_excused' || status === 'absent_unexcused') && !reason) {
        throw apiError_(400, 'Vui lòng nhập lý do vắng cho thành viên ' + member.fullName);
      }

      validated.push({
        id: date + '_' + memberId,
        date: date,
        memberId: memberId,
        memberName: member.fullName,
        className: member.className,
        status: status,
        reason: reason,
        recordedBy: user.username,
        updatedAt: nowIso
      });
    }

    var sheet = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
    var table = readTableByHeaders_(sheet, HEADERS.ATTENDANCE);
    var existingRowById = {};
    for (var r = 0; r < table.rows.length; r++) {
      var rowId = String(table.rows[r].data['id'] || '').trim();
      if (rowId) {
        existingRowById[rowId] = table.rows[r].rowNumber;
      }
    }

    var toAppend = [];
    for (var k = 0; k < validated.length; k++) {
      var rec = validated[k];
      var rowObj = {
        'id': rec.id,
        'date': rec.date,
        'member_id': rec.memberId,
        'member_name': rec.memberName,
        'class_name': rec.className,
        'status': rec.status,
        'reason': rec.reason,
        'recorded_by': rec.recordedBy,
        'updated_at': rec.updatedAt
      };

      if (existingRowById[rec.id]) {
        setRowValuesByHeader_(sheet, existingRowById[rec.id], table.colIndex, rowObj);
      } else {
        toAppend.push(buildRowArrayByHeader_(HEADERS.ATTENDANCE, table.colIndex, rowObj));
      }
    }

    if (toAppend.length > 0) {
      var startRow = sheet.getLastRow() + 1;
      var numCols = toAppend[0].length;
      var range = sheet.getRange(startRow, 1, toAppend.length, numCols);
      range.setNumberFormat('@');
      range.setValues(toAppend);
    }

    // Return refreshed records & availableDates for this date
    var allRecords = readAttendance_(ss);
    var dateSet = {};
    var recordsForDate = [];
    for (var j = 0; j < allRecords.length; j++) {
      if (allRecords[j].date) {
        dateSet[allRecords[j].date] = true;
      }
      if (allRecords[j].date === date) {
        recordsForDate.push(allRecords[j]);
      }
    }

    var availableDates = Object.keys(dateSet).sort(function (a, b) {
      return a < b ? 1 : (a > b ? -1 : 0);
    });

    return {
      records: recordsForDate,
      availableDates: availableDates
    };
  });
}

function handleAttendanceDeleteDate_(user, payload) {
  var date = String(payload.date || '').trim();
  validateDateStr_(date, 'Ngày cần xóa');

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var sheet = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
    var table = readTableByHeaders_(sheet, HEADERS.ATTENDANCE);

    var deletedCount = 0;
    for (var i = table.rows.length - 1; i >= 0; i--) {
      var rowDate = formatDateCell_(table.rows[i].data['date']);
      if (rowDate === date) {
        sheet.deleteRow(table.rows[i].rowNumber);
        deletedCount++;
      }
    }

    if (deletedCount === 0) {
      throw apiError_(404, 'Không có dữ liệu điểm danh cho ngày ' + date);
    }

    return { deleted: true, date: date };
  });
}

/* ============================================================================
 * FUND HANDLERS
 * ============================================================================ */

function handleFundGetOverview_(user, payload) {
  var month = payload.month ? String(payload.month).trim() : currentMonthStr_();
  validateMonthStr_(month, 'Tháng');

  var ss = ensureReadyWithOptionalLock_();
  return buildFundOverview_(ss, month);
}

function handleFundMarkMonthlyPaid_(user, payload) {
  var month = payload.month ? String(payload.month).trim() : '';
  var memberId = String(payload.memberId || '').trim();
  var paidDate = payload.date ? String(payload.date).trim() : todayStr_();

  validateMonthStr_(month, 'Tháng đóng quỹ');
  if (!memberId) {
    throw apiError_(400, 'Thiếu mã thành viên (memberId)');
  }
  validateDateStr_(paidDate, 'Ngày nộp quỹ');

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var members = readMembers_(ss);
    var member = null;
    for (var i = 0; i < members.length; i++) {
      if (members[i].id === memberId) {
        member = members[i];
        break;
      }
    }
    if (!member) {
      throw apiError_(404, 'Không tìm thấy thành viên: ' + memberId);
    }
    if (!member.active) {
      throw apiError_(400, 'Thành viên đã ngừng hoạt động');
    }

    var feeId = month + '_' + memberId;
    var feeSheet = ss.getSheetByName(SHEET_NAMES.MONTHLY_FEES);
    var feeTable = readTableByHeaders_(feeSheet, HEADERS.MONTHLY_FEES);

    var existingFeeRowNumber = -1;
    for (var f = 0; f < feeTable.rows.length; f++) {
      var rowId = String(feeTable.rows[f].data['id'] || '').trim();
      if (rowId === feeId) {
        if (toBool_(feeTable.rows[f].data['paid'], false)) {
          throw apiError_(409, member.fullName + ' đã nộp quỹ tháng ' + month + ' rồi');
        }
        existingFeeRowNumber = feeTable.rows[f].rowNumber;
        break;
      }
    }

    var txId = generateTxId_();
    var nowIso = new Date().toISOString();
    var txReason = 'Đóng quỹ tháng ' + month;

    var txSheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
    var txTable = readTableByHeaders_(txSheet, HEADERS.FUND_TRANSACTIONS);

    appendRowByHeader_(txSheet, txTable.colIndex, {
      'id': txId,
      'type': 'monthly_fee',
      'amount': MONTHLY_FEE_AMOUNT,
      'date': paidDate,
      'month': month,
      'actor_name': member.fullName,
      'member_id': member.id,
      'reason': txReason,
      'created_by': user.username,
      'created_at': nowIso
    }, {
      'id': '@', 'type': '@', 'date': '@', 'month': '@', 'actor_name': '@',
      'member_id': '@', 'reason': '@', 'created_by': '@', 'created_at': '@'
    });

    var feeRowObj = {
      'id': feeId,
      'month': month,
      'member_id': member.id,
      'member_name': member.fullName,
      'class_name': member.className,
      'amount': MONTHLY_FEE_AMOUNT,
      'paid': true,
      'paid_date': paidDate,
      'transaction_id': txId,
      'recorded_by': user.username
    };

    if (existingFeeRowNumber !== -1) {
      setRowValuesByHeader_(feeSheet, existingFeeRowNumber, feeTable.colIndex, feeRowObj);
    } else {
      appendRowByHeader_(feeSheet, feeTable.colIndex, feeRowObj, {
        'id': '@', 'month': '@', 'member_id': '@', 'member_name': '@',
        'class_name': '@', 'paid_date': '@', 'transaction_id': '@', 'recorded_by': '@'
      });
    }

    var overview = buildFundOverview_(ss, month);
    return {
      monthlyFee: {
        id: feeId,
        month: month,
        memberId: member.id,
        memberName: member.fullName,
        className: member.className,
        amount: MONTHLY_FEE_AMOUNT,
        paid: true,
        paidDate: paidDate,
        transactionId: txId,
        recordedBy: user.username
      },
      transaction: {
        id: txId,
        type: 'monthly_fee',
        amount: MONTHLY_FEE_AMOUNT,
        date: paidDate,
        month: month,
        actorName: member.fullName,
        memberId: member.id,
        reason: txReason,
        createdBy: user.username,
        createdAt: nowIso
      },
      summary: overview.summary
    };
  });
}

function handleFundUnmarkMonthlyPaid_(user, payload) {
  var month = payload.month ? String(payload.month).trim() : '';
  var memberId = String(payload.memberId || '').trim();
  var feeId = payload.id ? String(payload.id).trim() : (month && memberId ? month + '_' + memberId : '');

  if (!feeId) {
    throw apiError_(400, 'Thiếu month và memberId cần hủy nộp quỹ');
  }
  if (!month && feeId.indexOf('_') !== -1) {
    month = feeId.split('_')[0];
  }
  validateMonthStr_(month, 'Tháng');

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var feeSheet = ss.getSheetByName(SHEET_NAMES.MONTHLY_FEES);
    var feeTable = readTableByHeaders_(feeSheet, HEADERS.MONTHLY_FEES);

    var targetRowNumber = -1;
    var linkedTxId = '';
    for (var i = 0; i < feeTable.rows.length; i++) {
      if (String(feeTable.rows[i].data['id'] || '').trim() === feeId) {
        targetRowNumber = feeTable.rows[i].rowNumber;
        linkedTxId = String(feeTable.rows[i].data['transaction_id'] || '').trim();
        break;
      }
    }

    if (targetRowNumber === -1) {
      throw apiError_(404, 'Không tìm thấy bản ghi nộp quỹ tháng ' + month);
    }

    feeSheet.deleteRow(targetRowNumber);

    if (linkedTxId) {
      deleteTransactionRowById_(ss, linkedTxId);
    }

    var overview = buildFundOverview_(ss, month);
    return { summary: overview.summary };
  });
}

function handleFundAddTransaction_(user, payload) {
  var type = String(payload.type || '').trim();
  if (type !== 'deposit' && type !== 'withdraw' && type !== 'admin_adjust') {
    throw apiError_(400, 'Loại giao dịch không hợp lệ (chỉ hỗ trợ deposit, withdraw, admin_adjust)');
  }

  if (type === 'admin_adjust' && user.role !== 'admin') {
    throw apiError_(403, 'Chỉ Quản trị viên mới được phép điều chỉnh số dư trực tiếp');
  }

  var rawAmount = Number(payload.amount);
  if (!isFinite(rawAmount) || rawAmount === 0) {
    throw apiError_(400, 'Số tiền giao dịch phải khác 0');
  }

  var normalizedAmount;
  if (type === 'deposit') {
    if (rawAmount <= 0) {
      throw apiError_(400, 'Số tiền thêm quỹ phải lớn hơn 0');
    }
    normalizedAmount = rawAmount;
  } else if (type === 'withdraw') {
    normalizedAmount = -Math.abs(rawAmount);
  } else {
    // admin_adjust: cho phép + hoặc -
    normalizedAmount = rawAmount;
  }

  var actorName = String(payload.actorName || '').trim();
  var reason = String(payload.reason || '').trim();

  if (user.role !== 'admin') {
    if (!actorName) {
      throw apiError_(400, 'Vui lòng nhập tên người tài trợ / người nhận');
    }
    if (!reason) {
      throw apiError_(400, 'Thủ quỹ bắt buộc nhập lý do khi thêm hoặc rút quỹ');
    }
  } else if (!actorName) {
    actorName = user.displayName || user.username;
  }

  var date = payload.date ? String(payload.date).trim() : todayStr_();
  validateDateStr_(date, 'Ngày giao dịch');

  var month = payload.month ? String(payload.month).trim() : date.slice(0, 7);
  validateMonthStr_(month, 'Tháng áp dụng');

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var txId = generateTxId_();
    var nowIso = new Date().toISOString();

    var txSheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
    var txTable = readTableByHeaders_(txSheet, HEADERS.FUND_TRANSACTIONS);

    appendRowByHeader_(txSheet, txTable.colIndex, {
      'id': txId,
      'type': type,
      'amount': normalizedAmount,
      'date': date,
      'month': month,
      'actor_name': actorName,
      'member_id': '',
      'reason': reason,
      'created_by': user.username,
      'created_at': nowIso
    }, {
      'id': '@', 'type': '@', 'date': '@', 'month': '@', 'actor_name': '@',
      'member_id': '@', 'reason': '@', 'created_by': '@', 'created_at': '@'
    });

    var overview = buildFundOverview_(ss, month);
    return {
      transaction: {
        id: txId,
        type: type,
        amount: normalizedAmount,
        date: date,
        month: month,
        actorName: actorName,
        memberId: '',
        reason: reason,
        createdBy: user.username,
        createdAt: nowIso
      },
      summary: overview.summary
    };
  });
}

function handleFundUpdateTransaction_(user, payload) {
  var id = String(payload.id || '').trim();
  if (!id) {
    throw apiError_(400, 'Thiếu mã giao dịch (id)');
  }

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var txSheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
    var txTable = readTableByHeaders_(txSheet, HEADERS.FUND_TRANSACTIONS);

    var targetRow = null;
    for (var i = 0; i < txTable.rows.length; i++) {
      if (String(txTable.rows[i].data['id'] || '').trim() === id) {
        targetRow = txTable.rows[i];
        break;
      }
    }

    if (!targetRow) {
      throw apiError_(404, 'Không tìm thấy giao dịch: ' + id);
    }

    var current = rowToTransaction_(targetRow.data);
    var nextType = payload.type !== undefined ? String(payload.type).trim() : current.type;
    if (!VALID_TX_TYPES[nextType]) {
      throw apiError_(400, 'Loại giao dịch không hợp lệ');
    }

    var nextAmount = payload.amount !== undefined ? Number(payload.amount) : current.amount;
    if (!isFinite(nextAmount) || nextAmount === 0) {
      throw apiError_(400, 'Số tiền giao dịch phải khác 0');
    }
    if (nextType === 'deposit' || nextType === 'monthly_fee') {
      nextAmount = Math.abs(nextAmount);
    } else if (nextType === 'withdraw') {
      nextAmount = -Math.abs(nextAmount);
    }

    var nextDate = payload.date !== undefined ? String(payload.date).trim() : current.date;
    validateDateStr_(nextDate, 'Ngày giao dịch');

    var nextMonth = payload.month !== undefined ? String(payload.month).trim() : current.month;
    validateMonthStr_(nextMonth, 'Tháng');

    var nextActorName = payload.actorName !== undefined ? String(payload.actorName).trim() : current.actorName;
    var nextReason = payload.reason !== undefined ? String(payload.reason).trim() : current.reason;

    setRowValuesByHeader_(txSheet, targetRow.rowNumber, txTable.colIndex, {
      'type': nextType,
      'amount': nextAmount,
      'date': nextDate,
      'month': nextMonth,
      'actor_name': nextActorName,
      'reason': nextReason
    });

    // Đồng bộ lại MonthlyFees nếu giao dịch này gắn với khoản đóng quỹ tháng
    var feeSheet = ss.getSheetByName(SHEET_NAMES.MONTHLY_FEES);
    var feeTable = readTableByHeaders_(feeSheet, HEADERS.MONTHLY_FEES);
    for (var f = 0; f < feeTable.rows.length; f++) {
      if (String(feeTable.rows[f].data['transaction_id'] || '').trim() === id) {
        setRowValuesByHeader_(feeSheet, feeTable.rows[f].rowNumber, feeTable.colIndex, {
          'amount': nextAmount,
          'paid_date': nextDate
        });
        break;
      }
    }

    var overview = buildFundOverview_(ss, nextMonth);
    return {
      transaction: {
        id: id,
        type: nextType,
        amount: nextAmount,
        date: nextDate,
        month: nextMonth,
        actorName: nextActorName,
        memberId: current.memberId,
        reason: nextReason,
        createdBy: current.createdBy,
        createdAt: current.createdAt
      },
      summary: overview.summary
    };
  });
}

function handleFundDeleteTransaction_(user, payload) {
  var id = String(payload.id || '').trim();
  if (!id) {
    throw apiError_(400, 'Thiếu mã giao dịch (id)');
  }

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var txSheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
    var txTable = readTableByHeaders_(txSheet, HEADERS.FUND_TRANSACTIONS);

    var targetRow = null;
    for (var i = 0; i < txTable.rows.length; i++) {
      if (String(txTable.rows[i].data['id'] || '').trim() === id) {
        targetRow = txTable.rows[i];
        break;
      }
    }

    if (!targetRow) {
      throw apiError_(404, 'Không tìm thấy giao dịch: ' + id);
    }

    var txMonth = formatMonthCell_(targetRow.data['month']) || currentMonthStr_();
    txSheet.deleteRow(targetRow.rowNumber);

    // Nếu giao dịch thuộc MonthlyFees, xóa luôn bản ghi MonthlyFees liên kết để tránh lệch công thức
    var feeSheet = ss.getSheetByName(SHEET_NAMES.MONTHLY_FEES);
    var feeTable = readTableByHeaders_(feeSheet, HEADERS.MONTHLY_FEES);
    for (var f = feeTable.rows.length - 1; f >= 0; f--) {
      if (String(feeTable.rows[f].data['transaction_id'] || '').trim() === id) {
        feeSheet.deleteRow(feeTable.rows[f].rowNumber);
      }
    }

    var summaryMonth = payload.month ? String(payload.month).trim() : txMonth;
    if (!/^\d{4}-\d{2}$/.test(summaryMonth)) {
      summaryMonth = currentMonthStr_();
    }
    var overview = buildFundOverview_(ss, summaryMonth);

    return {
      deleted: true,
      id: id,
      summary: overview.summary
    };
  });
}

function buildFundOverview_(ss, month) {
  var members = readMembers_(ss);
  var activeMembers = members.filter(function (m) { return m.active; });

  var allMonthlyFees = readMonthlyFees_(ss);
  var savedByMemberId = {};
  var extraFees = [];
  var activeMemberIdSet = {};
  for (var m = 0; m < activeMembers.length; m++) {
    activeMemberIdSet[activeMembers[m].id] = true;
  }

  for (var f = 0; f < allMonthlyFees.length; f++) {
    var rec = allMonthlyFees[f];
    if (rec.month !== month) {
      continue;
    }
    savedByMemberId[rec.memberId] = rec;
    if (!activeMemberIdSet[rec.memberId] && rec.paid) {
      extraFees.push(rec);
    }
  }

  // Trả về 1 bản ghi MonthlyFeeRecord cho mỗi thành viên active (tổng hợp paid: false nếu chưa nộp)
  var monthlyFeesForMonth = activeMembers.map(function (member) {
    var existing = savedByMemberId[member.id];
    if (existing) {
      return existing;
    }
    return {
      id: month + '_' + member.id,
      month: month,
      memberId: member.id,
      memberName: member.fullName,
      className: member.className,
      amount: MONTHLY_FEE_AMOUNT,
      paid: false,
      paidDate: '',
      transactionId: '',
      recordedBy: ''
    };
  }).concat(extraFees);

  var transactions = readTransactions_(ss);
  transactions.sort(function (a, b) {
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;
    }
    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? 1 : -1;
    }
    return 0;
  });

  var clubBalance = 0;
  for (var i = 0; i < transactions.length; i++) {
    clubBalance += Number(transactions[i].amount) || 0;
  }

  var monthlyCollected = 0;
  var paidActiveCount = 0;
  for (var k = 0; k < monthlyFeesForMonth.length; k++) {
    var fee = monthlyFeesForMonth[k];
    if (fee.paid) {
      monthlyCollected += Number(fee.amount) || 0;
      if (activeMemberIdSet[fee.memberId]) {
        paidActiveCount++;
      }
    }
  }

  var totalActiveMembers = activeMembers.length;
  var monthlyTarget = totalActiveMembers * MONTHLY_FEE_AMOUNT;
  var monthlyDeficit = Math.min(0, monthlyCollected - monthlyTarget);
  var unpaidCount = Math.max(0, totalActiveMembers - paidActiveCount);

  return {
    summary: {
      clubBalance: clubBalance,
      month: month,
      monthlyFeePerMember: MONTHLY_FEE_AMOUNT,
      totalActiveMembers: totalActiveMembers,
      paidCount: paidActiveCount,
      unpaidCount: unpaidCount,
      monthlyTarget: monthlyTarget,
      monthlyCollected: monthlyCollected,
      monthlyDeficit: monthlyDeficit
    },
    monthlyFees: monthlyFeesForMonth,
    transactions: transactions
  };
}

function deleteTransactionRowById_(ss, txId) {
  var txSheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
  var txTable = readTableByHeaders_(txSheet, HEADERS.FUND_TRANSACTIONS);
  for (var i = txTable.rows.length - 1; i >= 0; i--) {
    if (String(txTable.rows[i].data['id'] || '').trim() === txId) {
      txSheet.deleteRow(txTable.rows[i].rowNumber);
    }
  }
}

/* ============================================================================
 * USERS MANAGEMENT HANDLERS (ADMIN ONLY)
 * ============================================================================ */

function handleUsersList_(user) {
  var ss = ensureReadyWithOptionalLock_();
  var users = readUsers_(ss);
  return {
    users: users.map(function (u) {
      return {
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        active: u.active
      };
    })
  };
}

function handleUsersSave_(currentUser, payload) {
  var username = String(payload.username || '').trim();
  var displayName = String(payload.displayName || '').trim();
  var role = String(payload.role || '').trim();
  var password = payload.password !== undefined ? String(payload.password) : '';

  if (!username || !/^[a-zA-Z0-9_.-]{2,40}$/.test(username)) {
    throw apiError_(400, 'Username phải dài 2-40 ký tự (chỉ gồm chữ, số, _, ., -)');
  }
  if (!displayName) {
    throw apiError_(400, 'Tên hiển thị không được để trống');
  }
  if (!VALID_ROLES[role]) {
    throw apiError_(400, 'Vai trò không hợp lệ (admin | treasurer | staff)');
  }

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var table = readTableByHeaders_(sheet, HEADERS.USERS);
    var users = readUsers_(ss);

    var existing = null;
    var existingRowNumber = -1;
    for (var i = 0; i < table.rows.length; i++) {
      var rowUser = String(table.rows[i].data['username'] || '').trim();
      if (rowUser.toLowerCase() === username.toLowerCase()) {
        existingRowNumber = table.rows[i].rowNumber;
        existing = findUserByUsername_(users, username);
        break;
      }
    }

    if (existing) {
      var nextActive = payload.active !== undefined ? toBool_(payload.active, true) : existing.active;

      // Bảo vệ không cho khóa hoặc hạ quyền quản trị viên active cuối cùng
      if (existing.role === 'admin' && existing.active && (role !== 'admin' || !nextActive)) {
        var otherActiveAdmins = users.filter(function (u) {
          return u.username.toLowerCase() !== existing.username.toLowerCase() && u.role === 'admin' && u.active;
        });
        if (otherActiveAdmins.length === 0) {
          throw apiError_(400, 'Không thể khóa hoặc hạ quyền tài khoản Quản trị viên duy nhất còn hoạt động');
        }
      }

      var salt = existing.salt;
      var passwordHash = existing.passwordHash;
      if (password.length > 0) {
        salt = generateSalt_();
        passwordHash = sha256Hex_(salt + password);
      }

      setRowValuesByHeader_(sheet, existingRowNumber, table.colIndex, {
        'username': existing.username,
        'password_hash': passwordHash,
        'salt': salt,
        'display_name': displayName,
        'role': role,
        'active': nextActive
      });

      return {
        user: {
          username: existing.username,
          displayName: displayName,
          role: role,
          active: nextActive
        }
      };
    }

    // Create new user
    if (!password) {
      throw apiError_(400, 'Vui lòng nhập mật khẩu cho tài khoản mới');
    }

    var newSalt = generateSalt_();
    var newHash = sha256Hex_(newSalt + password);
    var active = payload.active !== undefined ? toBool_(payload.active, true) : true;

    appendRowByHeader_(sheet, table.colIndex, {
      'username': username,
      'password_hash': newHash,
      'salt': newSalt,
      'display_name': displayName,
      'role': role,
      'active': active
    }, {
      'username': '@', 'password_hash': '@', 'salt': '@', 'display_name': '@', 'role': '@'
    });

    return {
      user: {
        username: username,
        displayName: displayName,
        role: role,
        active: active
      }
    };
  });
}

function handleUsersDelete_(currentUser, payload) {
  var username = String(payload.username || '').trim();
  if (!username) {
    throw apiError_(400, 'Thiếu username cần xóa');
  }
  if (username.toLowerCase() === currentUser.username.toLowerCase()) {
    throw apiError_(400, 'Không thể xóa tài khoản đang đăng nhập');
  }

  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureInitialized_(ss);

    var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
    var table = readTableByHeaders_(sheet, HEADERS.USERS);
    var users = readUsers_(ss);

    var targetRowNumber = -1;
    var targetUser = null;
    for (var i = 0; i < table.rows.length; i++) {
      var uName = String(table.rows[i].data['username'] || '').trim();
      if (uName.toLowerCase() === username.toLowerCase()) {
        targetRowNumber = table.rows[i].rowNumber;
        targetUser = findUserByUsername_(users, username);
        break;
      }
    }

    if (targetRowNumber === -1 || !targetUser) {
      throw apiError_(404, 'Không tìm thấy tài khoản: ' + username);
    }

    if (targetUser.role === 'admin' && targetUser.active) {
      var otherActiveAdmins = users.filter(function (u) {
        return u.username.toLowerCase() !== targetUser.username.toLowerCase() && u.role === 'admin' && u.active;
      });
      if (otherActiveAdmins.length === 0) {
        throw apiError_(400, 'Không thể xóa tài khoản Quản trị viên duy nhất');
      }
    }

    sheet.deleteRow(targetRowNumber);
    return { deleted: true, username: targetUser.username };
  });
}

/* ============================================================================
 * DATABASE INITIALIZATION & SCHEMA MIGRATION
 * ============================================================================ */

function getSpreadsheet_() {
  var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  var ss = propId ? SpreadsheetApp.openById(propId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw apiError_(500, 'Không tìm thấy Google Spreadsheet. Hãy gắn script vào Google Sheet hoặc đặt SPREADSHEET_ID trong Script Properties.');
  }
  return ss;
}

function ensureReadyWithOptionalLock_() {
  var ss = getSpreadsheet_();
  if (needsInitialization_(ss)) {
    return withLock_(function () {
      var lockedSs = getSpreadsheet_();
      ensureInitialized_(lockedSs);
      return lockedSs;
    });
  }
  return ss;
}

function needsInitialization_(ss) {
  var required = [
    SHEET_NAMES.MEMBERS,
    SHEET_NAMES.ATTENDANCE,
    SHEET_NAMES.MONTHLY_FEES,
    SHEET_NAMES.FUND_TRANSACTIONS,
    SHEET_NAMES.USERS
  ];
  for (var i = 0; i < required.length; i++) {
    var s = ss.getSheetByName(required[i]);
    if (!s || s.getLastRow() < 1) {
      return true;
    }
  }

  // Kiểm tra Members đã có đủ cột id và active chưa
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var lastCol = membersSheet.getLastColumn();
  if (lastCol > 0) {
    var headers = membersSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    if (headers.indexOf('id') === -1 || headers.indexOf('active') === -1) {
      return true;
    }
    if (membersSheet.getLastRow() >= 2) {
      var idIdx = headers.indexOf('id');
      var activeIdx = headers.indexOf('active');
      var vals = membersSheet.getRange(2, 1, membersSheet.getLastRow() - 1, lastCol).getValues();
      for (var r = 0; r < vals.length; r++) {
        var name = String(vals[r][0] || '').trim();
        if (name && (!String(vals[r][idIdx] || '').trim() || vals[r][activeIdx] === '')) {
          return true;
        }
      }
    }
  }

  // Kiểm tra Users đã có ít nhất 1 user chưa
  var usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  if (usersSheet.getLastRow() < 2) {
    return true;
  }

  return false;
}

function ensureInitialized_(ss) {
  ensureMembersSheet_(ss);
  ensureStandardSheet_(ss, SHEET_NAMES.ATTENDANCE, HEADERS.ATTENDANCE, ['@', '@', '@', '@', '@', '@', '@', '@', '@']);
  ensureStandardSheet_(ss, SHEET_NAMES.MONTHLY_FEES, HEADERS.MONTHLY_FEES, ['@', '@', '@', '@', '@', '0', null, '@', '@', '@']);
  ensureStandardSheet_(ss, SHEET_NAMES.FUND_TRANSACTIONS, HEADERS.FUND_TRANSACTIONS, ['@', '@', '0', '@', '@', '@', '@', '@', '@', '@']);
  ensureUsersSheet_(ss);
}

function ensureStandardSheet_(ss, name, expectedHeaders, columnFormats) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    if (sheet.getMaxColumns() < expectedHeaders.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), expectedHeaders.length - sheet.getMaxColumns());
    }
    var headerRange = sheet.getRange(1, 1, 1, expectedHeaders.length);
    headerRange.setValues([expectedHeaders]);
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
    if (columnFormats) {
      for (var c = 0; c < columnFormats.length; c++) {
        if (columnFormats[c]) {
          sheet.getRange(1, c + 1, Math.max(sheet.getMaxRows(), 100), 1).setNumberFormat(columnFormats[c]);
        }
      }
    }
    return sheet;
  }

  // Nếu thiếu cột nào trong sheet đã tồn tại, tự bổ sung vào cuối dòng tiêu đề
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  for (var i = 0; i < expectedHeaders.length; i++) {
    if (currentHeaders.indexOf(expectedHeaders[i]) === -1) {
      var nextCol = currentHeaders.length + 1;
      if (currentHeaders.length === 1 && currentHeaders[0] === '') {
        nextCol = 1;
        currentHeaders[0] = expectedHeaders[i];
      } else {
        currentHeaders.push(expectedHeaders[i]);
      }
      var cell = sheet.getRange(1, nextCol);
      cell.setValue(expectedHeaders[i]);
      cell.setFontWeight('bold');
    }
  }
  return sheet;
}

/**
 * Tự tạo hoặc nâng cấp tab Members:
 * Nếu ban đầu chỉ có `Họ tên`, `Lớp`, `Chức vụ`, tự động thêm cột `id` (M001, M002...) và `active` (TRUE).
 */
function ensureMembersSheet_(ss) {
  var sheet = ensureStandardSheet_(ss, SHEET_NAMES.MEMBERS, HEADERS.MEMBERS, ['@', '@', '@', '@', null]);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return sheet;
  }

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  var nameColIdx = headers.indexOf('Họ tên');
  var idColIdx = headers.indexOf('id');
  var activeColIdx = headers.indexOf('active');

  if (nameColIdx === -1 || idColIdx === -1 || activeColIdx === -1) {
    return sheet;
  }

  var dataRange = sheet.getRange(2, 1, lastRow - 1, lastCol);
  var values = dataRange.getValues();

  // Thu thập toàn bộ id đã có để sinh mã tiếp theo không trùng
  var existingIds = [];
  for (var i = 0; i < values.length; i++) {
    var curId = String(values[i][idColIdx] || '').trim();
    if (curId) {
      existingIds.push(curId);
    }
  }

  var changed = false;
  for (var r = 0; r < values.length; r++) {
    var fullName = String(values[r][nameColIdx] || '').trim();
    if (!fullName) {
      continue;
    }
    var rowId = String(values[r][idColIdx] || '').trim();
    if (!rowId) {
      rowId = generateNextMemberId_(existingIds);
      existingIds.push(rowId);
      values[r][idColIdx] = rowId;
      changed = true;
    }
    if (values[r][activeColIdx] === '' || values[r][activeColIdx] === null || values[r][activeColIdx] === undefined) {
      values[r][activeColIdx] = true;
      changed = true;
    }
  }

  if (changed) {
    sheet.getRange(2, idColIdx + 1, lastRow - 1, 1).setNumberFormat('@');
    dataRange.setValues(values);
  }

  return sheet;
}

function ensureUsersSheet_(ss) {
  var sheet = ensureStandardSheet_(ss, SHEET_NAMES.USERS, HEADERS.USERS, ['@', '@', '@', '@', '@', null]);
  if (sheet.getLastRow() < 2) {
    var defaultPass = PropertiesService.getScriptProperties().getProperty('DEFAULT_ADMIN_PASSWORD') || 'admin123';
    var salt = generateSalt_();
    var hash = sha256Hex_(salt + defaultPass);
    var table = readTableByHeaders_(sheet, HEADERS.USERS);
    appendRowByHeader_(sheet, table.colIndex, {
      'username': 'admin',
      'password_hash': hash,
      'salt': salt,
      'display_name': 'Quản trị viên',
      'role': 'admin',
      'active': true
    }, {
      'username': '@', 'password_hash': '@', 'salt': '@', 'display_name': '@', 'role': '@'
    });
  }
  return sheet;
}

/* ============================================================================
 * SHEET READERS & TABLE HELPERS
 * ============================================================================ */

function readMembers_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var table = readTableByHeaders_(sheet, HEADERS.MEMBERS);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var d = table.rows[i].data;
    var id = String(d['id'] || '').trim();
    var fullName = String(d['Họ tên'] || '').trim();
    if (!id && !fullName) {
      continue;
    }
    list.push({
      id: id,
      fullName: fullName,
      className: String(d['Lớp'] || '').trim(),
      position: String(d['Chức vụ'] || '').trim(),
      active: toBool_(d['active'], true)
    });
  }
  return list;
}

function readAttendance_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
  var table = readTableByHeaders_(sheet, HEADERS.ATTENDANCE);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var d = table.rows[i].data;
    var id = String(d['id'] || '').trim();
    if (!id) {
      continue;
    }
    list.push({
      id: id,
      date: formatDateCell_(d['date']),
      memberId: String(d['member_id'] || '').trim(),
      memberName: String(d['member_name'] || '').trim(),
      className: String(d['class_name'] || '').trim(),
      status: String(d['status'] || 'present').trim(),
      reason: String(d['reason'] || '').trim(),
      recordedBy: String(d['recorded_by'] || '').trim(),
      updatedAt: formatTimestampCell_(d['updated_at'])
    });
  }
  return list;
}

function readMonthlyFees_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.MONTHLY_FEES);
  var table = readTableByHeaders_(sheet, HEADERS.MONTHLY_FEES);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var d = table.rows[i].data;
    var id = String(d['id'] || '').trim();
    if (!id) {
      continue;
    }
    list.push({
      id: id,
      month: formatMonthCell_(d['month']),
      memberId: String(d['member_id'] || '').trim(),
      memberName: String(d['member_name'] || '').trim(),
      className: String(d['class_name'] || '').trim(),
      amount: Number(d['amount']) || 0,
      paid: toBool_(d['paid'], false),
      paidDate: formatDateCell_(d['paid_date']),
      transactionId: String(d['transaction_id'] || '').trim(),
      recordedBy: String(d['recorded_by'] || '').trim()
    });
  }
  return list;
}

function readTransactions_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.FUND_TRANSACTIONS);
  var table = readTableByHeaders_(sheet, HEADERS.FUND_TRANSACTIONS);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var d = table.rows[i].data;
    var id = String(d['id'] || '').trim();
    if (!id) {
      continue;
    }
    list.push(rowToTransaction_(d));
  }
  return list;
}

function rowToTransaction_(d) {
  return {
    id: String(d['id'] || '').trim(),
    type: String(d['type'] || '').trim(),
    amount: Number(d['amount']) || 0,
    date: formatDateCell_(d['date']),
    month: formatMonthCell_(d['month']),
    actorName: String(d['actor_name'] || '').trim(),
    memberId: String(d['member_id'] || '').trim(),
    reason: String(d['reason'] || '').trim(),
    createdBy: String(d['created_by'] || '').trim(),
    createdAt: formatTimestampCell_(d['created_at'])
  };
}

function readUsers_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var table = readTableByHeaders_(sheet, HEADERS.USERS);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var d = table.rows[i].data;
    var username = String(d['username'] || '').trim();
    if (!username) {
      continue;
    }
    list.push({
      username: username,
      passwordHash: String(d['password_hash'] || '').trim(),
      salt: String(d['salt'] || '').trim(),
      displayName: String(d['display_name'] || username).trim(),
      role: String(d['role'] || 'staff').trim(),
      active: toBool_(d['active'], true)
    });
  }
  return list;
}

function findUserByUsername_(users, username) {
  var target = String(username || '').trim().toLowerCase();
  for (var i = 0; i < users.length; i++) {
    if (users[i].username.toLowerCase() === target) {
      return users[i];
    }
  }
  return null;
}

function readTableByHeaders_(sheet, expectedHeaders) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { colIndex: {}, rows: [] };
  }

  var headerValues = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var colIndex = {};
  for (var c = 0; c < headerValues.length; c++) {
    var name = String(headerValues[c] || '').trim();
    if (name && colIndex[name] === undefined) {
      colIndex[name] = c;
    }
  }

  var rows = [];
  if (lastRow >= 2) {
    var dataValues = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var r = 0; r < dataValues.length; r++) {
      var rowObj = {};
      for (var header in colIndex) {
        if (Object.prototype.hasOwnProperty.call(colIndex, header)) {
          rowObj[header] = dataValues[r][colIndex[header]];
        }
      }
      rows.push({
        rowNumber: r + 2,
        data: rowObj
      });
    }
  }

  return {
    colIndex: colIndex,
    rows: rows
  };
}

function setRowValuesByHeader_(sheet, rowNumber, colIndex, valuesMap) {
  for (var key in valuesMap) {
    if (!Object.prototype.hasOwnProperty.call(valuesMap, key)) {
      continue;
    }
    if (colIndex[key] === undefined) {
      continue;
    }
    var cell = sheet.getRange(rowNumber, colIndex[key] + 1);
    var val = valuesMap[key];
    if (typeof val === 'string') {
      cell.setNumberFormat('@');
    }
    cell.setValue(val);
  }
}

function buildRowArrayByHeader_(defaultHeaders, colIndex, valuesMap) {
  var maxIdx = defaultHeaders.length - 1;
  for (var k in colIndex) {
    if (Object.prototype.hasOwnProperty.call(colIndex, k) && colIndex[k] > maxIdx) {
      maxIdx = colIndex[k];
    }
  }
  var arr = new Array(maxIdx + 1);
  for (var i = 0; i < arr.length; i++) {
    arr[i] = '';
  }
  for (var key in valuesMap) {
    if (Object.prototype.hasOwnProperty.call(valuesMap, key) && colIndex[key] !== undefined) {
      arr[colIndex[key]] = valuesMap[key];
    }
  }
  return arr;
}

function appendRowByHeader_(sheet, colIndex, valuesMap, textFormatMap) {
  var maxIdx = 0;
  for (var k in colIndex) {
    if (Object.prototype.hasOwnProperty.call(colIndex, k) && colIndex[k] > maxIdx) {
      maxIdx = colIndex[k];
    }
  }
  var rowArr = new Array(maxIdx + 1);
  for (var i = 0; i < rowArr.length; i++) {
    rowArr[i] = '';
  }
  for (var key in valuesMap) {
    if (Object.prototype.hasOwnProperty.call(valuesMap, key) && colIndex[key] !== undefined) {
      rowArr[colIndex[key]] = valuesMap[key];
    }
  }

  var nextRow = sheet.getLastRow() + 1;
  if (textFormatMap) {
    for (var fmtKey in textFormatMap) {
      if (Object.prototype.hasOwnProperty.call(textFormatMap, fmtKey) && colIndex[fmtKey] !== undefined && textFormatMap[fmtKey]) {
        sheet.getRange(nextRow, colIndex[fmtKey] + 1).setNumberFormat(textFormatMap[fmtKey]);
      }
    }
  }
  sheet.getRange(nextRow, 1, 1, rowArr.length).setValues([rowArr]);
}

/* ============================================================================
 * UTILITIES, LOCK, CRYPTO & VALIDATION
 * ============================================================================ */

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    throw apiError_(503, 'Hệ thống đang bận xử lý đồng thời, vui lòng thử lại sau vài giây');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function generateNextMemberId_(existingIds) {
  var maxNum = 0;
  for (var i = 0; i < existingIds.length; i++) {
    var m = /^M(\d+)$/i.exec(String(existingIds[i] || '').trim());
    if (m) {
      var n = parseInt(m[1], 10);
      if (n > maxNum) {
        maxNum = n;
      }
    }
  }
  var next = maxNum + 1;
  var padded = next < 10 ? '00' + next : (next < 100 ? '0' + next : String(next));
  return 'M' + padded;
}

function generateTxId_() {
  var stamp = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMMdd_HHmmss');
  var rand = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'TX_' + stamp + '_' + rand;
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] + 256) % 256;
    hex += (v < 16 ? '0' : '') + v.toString(16);
  }
  return hex;
}

function hmacSha256Base64Url_(input, secret) {
  var sigBytes = Utilities.computeHmacSha256Signature(input, secret, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
}

function base64UrlEncodeString_(str) {
  var bytes = Utilities.newBlob(str, 'text/plain', 'UTF-8').getBytes();
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64UrlDecodeToString_(b64url) {
  var padded = b64url;
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  var bytes = Utilities.base64DecodeWebSafe(padded);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

function todayStr_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
}

function currentMonthStr_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM');
}

function formatDateCell_(val) {
  if (!val) {
    return '';
  }
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, APP_TIMEZONE, 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  return s;
}

function formatMonthCell_(val) {
  if (!val) {
    return '';
  }
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, APP_TIMEZONE, 'yyyy-MM');
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}/.test(s)) {
    return s.slice(0, 7);
  }
  return s;
}

function formatTimestampCell_(val) {
  if (!val) {
    return '';
  }
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val).trim();
}

function toBool_(val, defaultVal) {
  if (val === true || val === 1) {
    return true;
  }
  if (val === false || val === 0) {
    return false;
  }
  if (typeof val === 'string') {
    var lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') {
      return true;
    }
    if (lower === 'false' || lower === '0' || lower === 'no') {
      return false;
    }
  }
  return defaultVal;
}

function validateDateStr_(val, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    throw apiError_(400, (label || 'Ngày') + ' phải có định dạng YYYY-MM-DD');
  }
}

function validateMonthStr_(val, label) {
  if (!/^\d{4}-\d{2}$/.test(val)) {
    throw apiError_(400, (label || 'Tháng') + ' phải có định dạng YYYY-MM');
  }
}

function apiError_(status, message) {
  var err = new Error(message);
  err.isApiError = true;
  err.status = status;
  return err;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function errorResponse_(status, message) {
  return jsonResponse_({
    ok: false,
    status: status,
    error: message
  });
}
