/*
 *  Licensed to GraphHopper GmbH under one or more contributor
 *  license agreements. See the NOTICE file distributed with this work for
 *  additional information regarding copyright ownership.
 *
 *  GraphHopper GmbH licenses this file to you under the Apache License,
 *  Version 2.0 (the "License"); you may not use this file except in
 *  compliance with the License. You may obtain a copy of the License at
 *
 *       http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

// Shared helpers for the demo pages (isochrone, map-matching, pt). See README.md in this folder.
// Plain JavaScript, no library needed, so jQuery, Vue and React pages can all use it.
var GHDemo = (function () {

    // status: an element with class "gh-status" and role="status".
    function setStatus(status, kind, text) {
        if (!status)
            return;
        status.className = 'gh-status' + (kind ? ' gh-status--' + kind : '');
        // errors interrupt a screen reader, loading and info do not
        status.setAttribute('role', kind === 'error' ? 'alert' : 'status');
        status.textContent = text || '';
    }

    function showLoading(status, text) {
        setStatus(status, 'loading', text || 'Loading…');
    }

    function showError(status, text) {
        setStatus(status, 'error', text);
    }

    function showInfo(status, text) {
        setStatus(status, 'info', text);
    }

    function clearStatus(status) {
        setStatus(status, '', '');
    }

    // Like fetch, but a failed request throws an Error whose message is GraphHopper's own message
    // (for example "Point 0 is out of bounds"), so pages can show it instead of a console error.
    function fetchChecked(url, options) {
        return fetch(url, options).then(function (response) {
            if (response.ok)
                return response;
            return response.text().then(function (body) {
                var message = 'The server answered with error ' + response.status + '.';
                try {
                    var json = JSON.parse(body);
                    if (json && json.message)
                        message = json.message;
                } catch (e) {
                    // the body is not JSON, keep the general message
                }
                var error = new Error(message);
                error.status = response.status;
                throw error;
            });
        }, function () {
            throw new Error('Could not reach the server. Check your internet connection and try again.');
        });
    }

    function fetchJson(url, options) {
        return fetchChecked(url, options).then(function (response) {
            return response.json();
        });
    }

    // Absolute URL on the same server, with the page's own protocol (so it also works on https).
    function serverUrl(path) {
        return window.location.protocol + '//' + window.location.host + path;
    }

    return {
        showLoading: showLoading,
        showError: showError,
        showInfo: showInfo,
        clearStatus: clearStatus,
        fetchChecked: fetchChecked,
        fetchJson: fetchJson,
        serverUrl: serverUrl
    };
})();
