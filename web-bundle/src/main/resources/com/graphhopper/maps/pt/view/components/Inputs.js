const TextInput = props => {
    return React.createElement(Input, Object.assign({}, props, {
        type: "text"
    }));
};

const NumberInput = props => {
    return React.createElement(Input, Object.assign({}, props, {
        type: "number"
    }));
};

const TimeInput = props => {
    return React.createElement(Input, Object.assign({}, props, {
        type: "time",
        commitWhileTyping: true
    }));
};

const DateInput = props => {
    return React.createElement(Input, Object.assign({}, props, {
        type: "date",
        commitWhileTyping: true
    }));
};

const Select = ({
                    value,
                    label,
                    options,
                    onChange,
                    actionType
                }) => {
    const id = "pt-" + actionType;
    return React.createElement("div", {
        className: "gh-field"
    }, React.createElement("label", {
        className: "gh-label",
        htmlFor: id
    }, label), React.createElement("select", {
        id: id,
        className: "gh-select",
        value: value,
        onChange: e => onChange({
            type: actionType,
            value: e.target.value
        })
    }, options.map((option, i) => {
        return React.createElement("option", {
            value: option.value,
            key: i
        }, option.label);
    })));
};

const Checkbox = ({
                      checked,
                      label,
                      onChange,
                      actionType
                  }) => {
    return React.createElement("label", {
        className: "gh-check"
    }, React.createElement("input", {
        type: "checkbox",
        checked: checked,
        onChange: e => onChange({
            type: actionType,
            value: e.target.checked
        })
    }), label);
};

// Keeps what the user types as a draft and only hands it on (onChange) when it is complete: on Enter or when
// leaving the box. Otherwise every key press would start a search with a half typed value.
// onChange returns an error text if it cannot use the value, the draft then stays so the user can fix it. It
// returns false for a time or date that is not complete yet, the old value comes back if the user leaves it so.
class Input extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            draft: null,
            error: null
        };
    }

    componentDidUpdate(prevProps) {
        // a new value from outside, for example a click on the map, replaces the draft
        if (this.state.draft !== null && prevProps.value !== this.props.value && this.props.value !== "") {
            this.setState({
                draft: null,
                error: null
            });
        }
    }

    _commit(draft, isLeaving) {
        const error = this.props.onChange({
            type: this.props.actionType,
            value: draft
        });
        if (error === false && !isLeaving) return;
        this.setState(error ? {
            error: error
        } : {
            draft: null,
            error: null
        });
    }

    _onType(e) {
        const draft = e.target.value;
        this.setState({
            draft: draft,
            error: null
        });
        if (this.props.commitWhileTyping) this._commit(draft, false);
    }

    _onLeave() {
        if (this.state.draft !== null) this._commit(this.state.draft, true);
    }

    render() {
        const {value, label, type, actionType, commitWhileTyping, onChange, ...attributes} = this.props;
        const {draft, error} = this.state;
        const id = "pt-" + actionType;
        return React.createElement("div", {
            className: "gh-field"
        }, React.createElement("label", {
            className: "gh-label",
            htmlFor: id
        }, label), React.createElement("input", Object.assign({
            autoComplete: "off"
        }, attributes, {
            id: id,
            className: "gh-input",
            type: type,
            value: draft !== null ? draft : value,
            "aria-invalid": error !== null,
            "aria-describedby": error !== null ? id + "-error" : undefined,
            onChange: e => this._onType(e),
            onBlur: () => this._onLeave(),
            onKeyDown: e => {
                if (e.key === "Enter") this._onLeave();
            }
        })), error !== null ? React.createElement("span", {
            id: id + "-error",
            className: "inputError",
            role: "alert"
        }, error) : null);
    }
}

export { TextInput, NumberInput, TimeInput, DateInput, Select, Checkbox };
