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

import SearchInput from "./SearchInput.js";
import TripDisplay from "./TripDisplay.js";
import StatusMessage from "../components/StatusMessage.js";
export default (({
                   status,
                   resultRef,
                   routes,
                   search,
                   onSearchChange,
                   onSearchSubmit,
                   onSelectIndex
                 }) => {
  return React.createElement("div", {
    className: "sidebar"
  }, React.createElement("h1", {
    className: "gh-title"
  }, "Public Transport"), React.createElement("p", {
    className: "gh-hint"
  }, "Plans a trip by bus or train. Click the map to set the start and the destination, or type them."), React.createElement(SearchInput, {
    search: search,
    onSearchChange: onSearchChange,
    onSubmit: onSearchSubmit
  }), React.createElement("div", {
    ref: resultRef
  }, React.createElement(StatusMessage, status), !routes.isFetching && routes.isLastQuerySuccess ? React.createElement(TripDisplay, {
    trips: routes,
    onSelectIndex: onSelectIndex
  }) : null));
});
