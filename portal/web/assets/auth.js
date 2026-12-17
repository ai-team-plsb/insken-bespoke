/* Cognito terus dari pelayar (CONTRACT bahagian 10) dan mod setempat (bahagian 11). */
(function () {
  'use strict';
  var P = window.Portal;

  var RALAT = {
    NotAuthorizedException: 'E-mel atau kata laluan tidak betul.',
    UserNotFoundException: 'E-mel atau kata laluan tidak betul.',
    UserNotConfirmedException: 'Akaun belum disahkan. Masukkan kod yang dihantar ke e-mel anda.',
    UsernameExistsException: 'E-mel ini sudah didaftarkan. Sila log masuk.',
    CodeMismatchException: 'Kod tidak betul.',
    ExpiredCodeException: 'Kod sudah tamat tempoh. Minta kod baharu.',
    InvalidPasswordException: 'Kata laluan terlalu lemah. Guna sekurang-kurangnya 8 aksara dengan huruf besar, huruf kecil dan nombor.',
    InvalidParameterException: 'Maklumat tidak sah. Semak e-mel dan kata laluan.',
    LimitExceededException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
    TooManyRequestsException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
    TooManyFailedAttemptsException: 'Terlalu banyak percubaan. Cuba lagi sebentar.',
    CodeDeliveryFailureException: 'Kod tidak dapat dihantar ke e-mel ini.'
  };

  function decode(jwt) {
    try {
      var b = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(b))));
    } catch (_e) { return {}; }
  }

  // create('pemohon' | 'staf') -> objek Auth. Token disimpan dalam sessionStorage, kunci berasingan setiap peranan.
  function create(role) {
    var K = 'semy.' + role + '.';
    var ss = window.sessionStorage;
    var A = { role: role };

    function cfg() { return P.config(); }
    function cognito(action, body) {
      return cfg().then(function (c) {
        return fetch('https://cognito-idp.' + c.region + '.amazonaws.com/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': 'AWSCognitoIdentityProviderService.' + action },
          body: JSON.stringify(Object.assign({ ClientId: c.userPoolClientId }, body))
        }).catch(function () { throw new Error('Tidak dapat menghubungi pelayan log masuk. Cuba lagi.'); })
          .then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
              if (r.ok) return j;
              var code = String(j.__type || '').split('#').pop();
              var e = new Error(RALAT[code] || 'Ralat log masuk. Cuba lagi.');
              e.code = code;
              throw e;
            });
          });
      });
    }
    function keep(res) {
      var a = res.AuthenticationResult;
      if (!a) throw new Error('Akaun memerlukan tindakan tambahan. Hubungi pentadbir.');
      ss.setItem(K + 'id', a.IdToken);
      if (a.RefreshToken) ss.setItem(K + 'refresh', a.RefreshToken);
      ss.setItem(K + 'email', decode(a.IdToken).email || ss.getItem(K + 'email') || '');
    }

    A.token = function () { return ss.getItem(K + 'id'); };
    A.signedIn = function () { return !!A.token(); };
    A.email = function () { return ss.getItem(K + 'email') || ''; };
    A.logout = function () { ['id', 'refresh', 'email'].forEach(function (k) { ss.removeItem(K + k); }); };
    A.isLocal = function () { return cfg().then(function (c) { return !!c.local; }); };

    A.login = function (email, password) {
      return cfg().then(function (c) {
        if (c.local) {
          ss.setItem(K + 'id', (role === 'staf' ? 'local-staf:' : 'local:') + email);
          ss.setItem(K + 'email', email);
          return;
        }
        return cognito('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: password } })
          .then(function (res) { ss.setItem(K + 'email', email); keep(res); });
      });
    };
    // Log masuk dengan jenis + no. pendaftaran organisasi (POST /api/auth/masuk). Simpan token seperti keep().
    A.loginOrg = function (jenis, no, password) {
      return P.request('POST', '/api/auth/masuk', { jenis: jenis, no: no, password: password }).then(function (res) {
        ss.setItem(K + 'email', res.email || '');
        keep({ AuthenticationResult: { IdToken: res.idToken, RefreshToken: res.refreshToken } });
      });
    };
    // Daftar akaun organisasi (POST /api/auth/daftar). Janji: { email, perluSah }.
    A.signUpOrg = function (jenis, no, email, password) {
      return P.request('POST', '/api/auth/daftar', { jenis: jenis, no: no, email: email, password: password });
    };
    A.refresh = function () {
      return cfg().then(function (c) {
        var rt = ss.getItem(K + 'refresh');
        if (c.local || !rt) throw new Error('Tiada token segar.');
        return cognito('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: rt } }).then(keep);
      });
    };
    A.signUp = function (email, password) {
      return cognito('SignUp', { Username: email, Password: password, UserAttributes: [{ Name: 'email', Value: email }] });
    };
    A.confirm = function (email, code) { return cognito('ConfirmSignUp', { Username: email, ConfirmationCode: code }); };
    A.resend = function (email) { return cognito('ResendConfirmationCode', { Username: email }); };
    A.forgot = function (email) { return cognito('ForgotPassword', { Username: email }); };
    A.confirmForgot = function (email, code, password) {
      return cognito('ConfirmForgotPassword', { Username: email, ConfirmationCode: code, Password: password });
    };
    return A;
  }
  P.Auth = { create: create };
})();
