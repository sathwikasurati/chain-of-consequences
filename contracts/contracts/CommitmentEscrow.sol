// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title CommitmentEscrow
/// @notice Holds a project's bounty money and releases it ONLY when the
///         WHEN / IF / THEN commitment is satisfied:
///         WHEN  the agreed upstream event is reported by the event adapter,
///         IF    a contributor submits work AND the named maintainer approves it,
///         THEN  the locked money goes to the contributor.
contract CommitmentEscrow {
    enum Status { None, Funded, Triggered, WorkSubmitted, Released, Refunded }

    struct Commitment {
        address creator;      // project treasury that locked the money (e.g. Project B)
        address maintainer;   // the ONLY address allowed to approve the work
        address contributor;  // filled in when someone submits work
        uint256 amount;       // locked amount in wei (1 ETH = 10^18 wei)
        bytes32 triggerEvent; // hash of the event this commitment waits for
        Status status;
        string workRef;       // link to the migration pull request
    }

    /// The backend service that is allowed to report outside events (the "event adapter").
    address public immutable eventAdapter;
    uint256 public commitmentCount;
    mapping(uint256 => Commitment) public commitments;

    event CommitmentCreated(uint256 indexed id, address indexed creator, address maintainer, uint256 amount, bytes32 triggerEvent);
    event CommitmentTriggered(uint256 indexed id, bytes32 triggerEvent);
    event WorkSubmitted(uint256 indexed id, address indexed contributor, string workRef);
    event FundsReleased(uint256 indexed id, address indexed contributor, uint256 amount);
    event Refunded(uint256 indexed id, address indexed creator, uint256 amount);

    error NotAdapter();
    error NotMaintainer();
    error NotCreator();
    error WrongStatus(Status expected, Status actual);
    error EventMismatch();
    error NoFunds();
    error ZeroAddress();
    error TransferFailed();

    constructor(address _eventAdapter) {
        if (_eventAdapter == address(0)) revert ZeroAddress();
        eventAdapter = _eventAdapter;
    }

    /// Project B locks money and names the maintainer + the event it waits for.
    function createCommitment(address maintainer, bytes32 triggerEvent) external payable returns (uint256 id) {
        if (msg.value == 0) revert NoFunds();
        if (maintainer == address(0)) revert ZeroAddress();
        id = ++commitmentCount;
        commitments[id] = Commitment({
            creator: msg.sender,
            maintainer: maintainer,
            contributor: address(0),
            amount: msg.value,
            triggerEvent: triggerEvent,
            status: Status.Funded,
            workRef: ""
        });
        emit CommitmentCreated(id, msg.sender, maintainer, msg.value, triggerEvent);
    }

    /// WHEN: only the event adapter may say "the event you were waiting for happened".
    function reportEvent(uint256 id, bytes32 eventType) external {
        if (msg.sender != eventAdapter) revert NotAdapter();
        Commitment storage c = commitments[id];
        _requireStatus(c, Status.Funded);
        if (c.triggerEvent != eventType) revert EventMismatch();
        c.status = Status.Triggered;
        emit CommitmentTriggered(id, eventType);
    }

    /// IF (part 1): a contributor submits migration work. Their address becomes the payee.
    function submitWork(uint256 id, string calldata workRef) external {
        Commitment storage c = commitments[id];
        _requireStatus(c, Status.Triggered);
        c.contributor = msg.sender;
        c.workRef = workRef;
        c.status = Status.WorkSubmitted;
        emit WorkSubmitted(id, msg.sender, workRef);
    }

    /// IF (part 2) + THEN: only the named maintainer can approve, which releases the money.
    function approveAndRelease(uint256 id) external {
        Commitment storage c = commitments[id];
        if (msg.sender != c.maintainer) revert NotMaintainer();
        _requireStatus(c, Status.WorkSubmitted);
        c.status = Status.Released; // change state BEFORE sending money (blocks re-entrancy attacks)
        uint256 amount = c.amount;
        (bool ok, ) = c.contributor.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit FundsReleased(id, c.contributor, amount);
    }

    /// Creator can take the money back while the event has not happened yet.
    function refund(uint256 id) external {
        Commitment storage c = commitments[id];
        if (msg.sender != c.creator) revert NotCreator();
        _requireStatus(c, Status.Funded);
        c.status = Status.Refunded;
        uint256 amount = c.amount;
        (bool ok, ) = c.creator.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Refunded(id, c.creator, amount);
    }

    function _requireStatus(Commitment storage c, Status expected) private view {
        if (c.status != expected) revert WrongStatus(expected, c.status);
    }
}
